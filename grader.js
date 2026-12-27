// Solves a puzzle the way a person would, to rate it and to explain hints.
//
// Each technique looks for one step and describes it, without changing anything:
//   units      the rows, columns or boxes to look at (indexes into UNITS)
//   pattern    the cells that form the pattern
//   digits     the numbers involved
//   requires   candidates that must be absent for the step to be true: [{ cells, mask }]
//   placement  { cell, digit }, or else removals: { cells, mask }
import { UNITS, PEERS, bit, bitCount, digitsIn, candidatesFor } from './solver.js';

const ALL = 0x1ff;
// UNITS holds 9 rows, then 9 columns, then 9 boxes.
const LINES = [...Array(18).keys()];
const BOXES = [...Array(9).keys()].map((i) => i + 18);

function place(state, cell, digit) {
  state.values[cell] = digit;
  state.candidates[cell] = 0;
  for (const peer of PEERS[cell]) state.candidates[peer] &= ~bit(digit);
}

export const createState = (values) => ({
  values: values.slice(),
  candidates: values.map((_, cell) => candidatesFor(values, cell))
});

export function applyStep(state, { placement, removals }) {
  if (placement) place(state, placement.cell, placement.digit);
  else for (const cell of removals.cells) state.candidates[cell] &= ~removals.mask;
}

export const isValidStep = ({ candidates }, { requires }) =>
  requires.every(({ cells, mask }) => cells.every((cell) => !(candidates[cell] & mask)));

// A step that rules candidates out, or null if there is nothing left to rule out.
function removal(state, cells, mask, details) {
  const affected = cells.filter((cell) => state.candidates[cell] & mask);
  return affected.length ? { ...details, removals: { cells: affected, mask } } : null;
}

function combinations(items, size) {
  if (size === 0) return [[]];
  return items.flatMap((item, index) =>
    combinations(items.slice(index + 1), size - 1).map((rest) => [item, ...rest]));
}

const unionOf = (state, cells) => cells.reduce((mask, cell) => mask | state.candidates[cell], 0);
const without = (cells, excluded) => cells.filter((cell) => !excluded.includes(cell));

function nakedSingle(state) {
  const cell = state.candidates.findIndex((mask) => bitCount(mask) === 1);
  if (cell === -1) return null;
  const [digit] = digitsIn(state.candidates[cell]);
  return {
    units: [],
    pattern: [cell],
    digits: [digit],
    requires: [{ cells: [cell], mask: ALL & ~bit(digit) }],
    placement: { cell, digit }
  };
}

// A number that fits in only one cell of a unit.
const hiddenSingle = (indexes) => (state) => {
  // The fullest unit comes first, because it is the easiest one to check.
  const gaps = (index) => UNITS[index].filter((cell) => !state.values[cell]).length;
  for (const index of [...indexes].sort((a, b) => gaps(a) - gaps(b))) {
    for (let digit = 1; digit <= 9; digit++) {
      const cells = UNITS[index].filter((cell) => state.candidates[cell] & bit(digit));
      if (cells.length !== 1) continue;
      return {
        units: [index],
        pattern: cells,
        digits: [digit],
        requires: [{ cells: without(UNITS[index], cells), mask: bit(digit) }],
        placement: { cell: cells[0], digit }
      };
    }
  }
  return null;
};

// How many cells could be filled right now just by checking the boxes.
function countBoxMoves({ candidates }) {
  const found = new Set();
  for (const index of BOXES) {
    for (let digit = 1; digit <= 9; digit++) {
      const cells = UNITS[index].filter((cell) => candidates[cell] & bit(digit));
      if (cells.length === 1) found.add(cells[0]);
    }
  }
  return found.size;
}

// A digit confined to the overlap of two units can be removed from the rest of the other one.
function lockedCandidates(state) {
  for (const [index, unit] of UNITS.entries()) {
    for (let digit = 1; digit <= 9; digit++) {
      const cells = unit.filter((cell) => state.candidates[cell] & bit(digit));
      if (cells.length < 2 || cells.length > 3) continue;
      for (const [otherIndex, other] of UNITS.entries()) {
        if (otherIndex === index || !cells.every((cell) => other.includes(cell))) continue;
        const step = removal(state, without(other, cells), bit(digit), {
          units: [index, otherIndex],
          pattern: cells,
          digits: [digit],
          requires: [{ cells: without(unit, cells), mask: bit(digit) }]
        });
        if (step) return step;
      }
    }
  }
  return null;
}

// `size` cells that hold only `size` digits between them.
const nakedSubset = (size) => (state) => {
  for (const [index, unit] of UNITS.entries()) {
    const empty = unit.filter((cell) => state.candidates[cell]);
    if (empty.length <= size) continue;
    for (const group of combinations(empty, size)) {
      const mask = unionOf(state, group);
      if (bitCount(mask) !== size) continue;
      const step = removal(state, without(empty, group), mask, {
        units: [index],
        pattern: group,
        digits: digitsIn(mask),
        requires: [{ cells: group, mask: ALL & ~mask }]
      });
      if (step) return step;
    }
  }
  return null;
};

// `size` digits that appear only in the same `size` cells of a unit.
const hiddenSubset = (size) => (state) => {
  for (const [index, unit] of UNITS.entries()) {
    const empty = unit.filter((cell) => state.candidates[cell]);
    if (empty.length <= size) continue;
    for (const group of combinations(empty, size)) {
      const others = without(empty, group);
      const only = unionOf(state, group) & ~unionOf(state, others);
      if (bitCount(only) !== size) continue;
      const step = removal(state, group, ALL & ~only, {
        units: [index],
        pattern: group,
        digits: digitsIn(only),
        requires: [{ cells: without(unit, group), mask: only }]
      });
      if (step) return step;
    }
  }
  return null;
};

// X-Wing (size 2) and Swordfish (size 3). `units` are the lines that confine the digit,
// and `cover` the crossing lines it can then be removed from.
const fish = (size) => (state) => {
  for (let digit = 1; digit <= 9; digit++) {
    for (const [base, cover] of [[0, 9], [9, 0]]) {
      const lines = UNITS.slice(base, base + 9)
        .map((cells, i) => ({
          index: base + i,
          cells,
          positions: cells.map((cell, j) => (state.candidates[cell] & bit(digit) ? j : -1))
            .filter((j) => j >= 0)
        }))
        .filter((line) => line.positions.length >= 2 && line.positions.length <= size);

      for (const group of combinations(lines, size)) {
        const positions = [...new Set(group.flatMap((line) => line.positions))];
        if (positions.length !== size) continue;
        const inBase = group.flatMap((line) => line.cells);
        const pattern = inBase.filter((cell) => state.candidates[cell] & bit(digit));
        const targets = without(positions.flatMap((i) => UNITS[cover + i]), inBase);
        const step = removal(state, targets, bit(digit), {
          units: group.map((line) => line.index),
          cover: positions.map((i) => cover + i),
          pattern,
          digits: [digit],
          requires: [{ cells: without(inBase, pattern), mask: bit(digit) }]
        });
        if (step) return step;
      }
    }
  }
  return null;
};

// The pattern is the pivot followed by its two wings.
function xyWing(state) {
  const { candidates } = state;
  for (let pivot = 0; pivot < 81; pivot++) {
    if (bitCount(candidates[pivot]) !== 2) continue;
    const wings = PEERS[pivot].filter((cell) => bitCount(candidates[cell]) === 2);
    for (const [a, b] of combinations(wings, 2)) {
      const shared = candidates[a] & candidates[b];
      if (bitCount(shared) !== 1 || (candidates[pivot] & shared)) continue;
      if ((candidates[a] | candidates[b]) !== (candidates[pivot] | shared)) continue;
      const pattern = [pivot, a, b];
      const targets = without(PEERS[a].filter((cell) => PEERS[b].includes(cell)), pattern);
      const step = removal(state, targets, shared, {
        units: [],
        pattern,
        digits: digitsIn(shared),
        requires: pattern.map((cell) => ({ cells: [cell], mask: ALL & ~candidates[cell] }))
      });
      if (step) return step;
    }
  }
  return null;
}

// Easiest for a person first: scanning a box is easier than scanning a row or column,
// and both are easier than working out the only number left for a cell.
const TECHNIQUES = [
  { name: 'box single', tier: 1, find: hiddenSingle(BOXES) },
  { name: 'line single', tier: 1, find: hiddenSingle(LINES) },
  { name: 'naked single', tier: 1, find: nakedSingle },
  { name: 'locked candidates', tier: 2, find: lockedCandidates },
  { name: 'naked pair', tier: 2, find: nakedSubset(2) },
  { name: 'hidden pair', tier: 2, find: hiddenSubset(2) },
  { name: 'naked triple', tier: 3, find: nakedSubset(3) },
  { name: 'hidden triple', tier: 3, find: hiddenSubset(3) },
  { name: 'x-wing', tier: 3, find: fish(2) },
  { name: 'xy-wing', tier: 4, find: xyWing },
  { name: 'swordfish', tier: 4, find: fish(3) }
];

// The easiest step available, or null if none of the techniques applies.
export function findStep(state) {
  for (const { name, tier, find } of TECHNIQUES) {
    const step = find(state);
    if (step) return { technique: name, tier, ...step };
  }
  return null;
}

const UNSOLVED_TIER = 5;
const OPENING_PLACEMENTS = 25;

// Describes what solving a puzzle asks of a person:
//   tier             hardest technique needed, 1 to 4, or 5 if none of them is enough
//   needsLines       rows or columns have to be checked, not only boxes
//   needsCounting    some cell has to be solved by ruling out the other eight numbers
//   advancedSteps    number of steps beyond single numbers
//   fewestBoxMoves   the tightest point early on, counted in moves found by checking boxes
// onStep(techniqueName, { values, candidates }) is called after every step.
export function ratePuzzle(givens, onStep) {
  const state = createState(givens);
  const rating = {
    tier: 1, needsLines: false, needsCounting: false, advancedSteps: 0, fewestBoxMoves: 81
  };
  let placed = 0;

  while (state.values.includes(0)) {
    if (placed < OPENING_PLACEMENTS) {
      rating.fewestBoxMoves = Math.min(rating.fewestBoxMoves, countBoxMoves(state));
    }
    const step = findStep(state);
    if (!step) return { ...rating, tier: UNSOLVED_TIER };
    applyStep(state, step);

    rating.tier = Math.max(rating.tier, step.tier);
    if (step.technique === 'line single') rating.needsLines = true;
    if (step.technique === 'naked single') rating.needsCounting = true;
    if (step.placement) placed++;
    else rating.advancedSteps++;
    onStep?.(step.technique, state);
  }
  return rating;
}
