// Rates a puzzle by solving it the way a person would.
// Each technique makes at most one step and returns true if it changed something.
import { UNITS, PEERS, bit, bitCount, digitsIn, candidatesFor } from './solver.js';

function place(state, cell, digit) {
  state.values[cell] = digit;
  state.candidates[cell] = 0;
  for (const peer of PEERS[cell]) state.candidates[peer] &= ~bit(digit);
}

function eliminate(state, cells, mask) {
  let changed = false;
  for (const cell of cells) {
    if (state.candidates[cell] & mask) {
      state.candidates[cell] &= ~mask;
      changed = true;
    }
  }
  return changed;
}

function combinations(items, size) {
  if (size === 0) return [[]];
  return items.flatMap((item, index) =>
    combinations(items.slice(index + 1), size - 1).map((rest) => [item, ...rest]));
}

const unionOf = (state, cells) => cells.reduce((mask, cell) => mask | state.candidates[cell], 0);

function nakedSingle(state) {
  const cell = state.candidates.findIndex((mask) => bitCount(mask) === 1);
  if (cell === -1) return false;
  place(state, cell, digitsIn(state.candidates[cell])[0]);
  return true;
}

function hiddenSingle(state) {
  for (const unit of UNITS) {
    for (let digit = 1; digit <= 9; digit++) {
      const cells = unit.filter((cell) => state.candidates[cell] & bit(digit));
      if (cells.length === 1) {
        place(state, cells[0], digit);
        return true;
      }
    }
  }
  return false;
}

// A digit confined to the overlap of two units can be removed from the rest of the other one.
function lockedCandidates(state) {
  for (const unit of UNITS) {
    for (let digit = 1; digit <= 9; digit++) {
      const cells = unit.filter((cell) => state.candidates[cell] & bit(digit));
      if (cells.length < 2 || cells.length > 3) continue;
      for (const other of UNITS) {
        if (other === unit || !cells.every((cell) => other.includes(cell))) continue;
        const rest = other.filter((cell) => !cells.includes(cell));
        if (eliminate(state, rest, bit(digit))) return true;
      }
    }
  }
  return false;
}

// `size` cells that hold only `size` digits between them.
const nakedSubset = (size) => (state) => {
  for (const unit of UNITS) {
    const empty = unit.filter((cell) => state.candidates[cell]);
    if (empty.length <= size) continue;
    for (const group of combinations(empty, size)) {
      const mask = unionOf(state, group);
      if (bitCount(mask) !== size) continue;
      if (eliminate(state, empty.filter((cell) => !group.includes(cell)), mask)) return true;
    }
  }
  return false;
};

// `size` digits that appear only in the same `size` cells of a unit.
const hiddenSubset = (size) => (state) => {
  for (const unit of UNITS) {
    const empty = unit.filter((cell) => state.candidates[cell]);
    if (empty.length <= size) continue;
    for (const group of combinations(empty, size)) {
      const elsewhere = unionOf(state, empty.filter((cell) => !group.includes(cell)));
      const only = unionOf(state, group) & ~elsewhere;
      if (bitCount(only) !== size) continue;
      if (eliminate(state, group, 0x1ff & ~only)) return true;
    }
  }
  return false;
};

// X-Wing (size 2) and Swordfish (size 3).
const fish = (size) => (state) => {
  for (let digit = 1; digit <= 9; digit++) {
    for (const [base, cover] of [[0, 9], [9, 0]]) {
      const lines = UNITS.slice(base, base + 9)
        .map((cells) => ({
          cells,
          positions: cells.map((cell, i) => (state.candidates[cell] & bit(digit) ? i : -1))
            .filter((i) => i >= 0)
        }))
        .filter((line) => line.positions.length >= 2 && line.positions.length <= size);

      for (const group of combinations(lines, size)) {
        const positions = [...new Set(group.flatMap((line) => line.positions))];
        if (positions.length !== size) continue;
        const inBase = group.flatMap((line) => line.cells);
        const targets = positions.flatMap((i) => UNITS[cover + i])
          .filter((cell) => !inBase.includes(cell));
        if (eliminate(state, targets, bit(digit))) return true;
      }
    }
  }
  return false;
};

function xyWing(state) {
  const { candidates } = state;
  for (let pivot = 0; pivot < 81; pivot++) {
    if (bitCount(candidates[pivot]) !== 2) continue;
    const wings = PEERS[pivot].filter((cell) => bitCount(candidates[cell]) === 2);
    for (const [a, b] of combinations(wings, 2)) {
      const shared = candidates[a] & candidates[b];
      if (bitCount(shared) !== 1 || (candidates[pivot] & shared)) continue;
      if ((candidates[a] | candidates[b]) !== (candidates[pivot] | shared)) continue;
      const targets = PEERS[a].filter((cell) => PEERS[b].includes(cell));
      if (eliminate(state, targets, shared)) return true;
    }
  }
  return false;
}

// Easiest first.
const TECHNIQUES = [
  { name: 'naked single', tier: 1, apply: nakedSingle },
  { name: 'hidden single', tier: 1, apply: hiddenSingle },
  { name: 'locked candidates', tier: 2, apply: lockedCandidates },
  { name: 'naked pair', tier: 2, apply: nakedSubset(2) },
  { name: 'hidden pair', tier: 2, apply: hiddenSubset(2) },
  { name: 'naked triple', tier: 3, apply: nakedSubset(3) },
  { name: 'hidden triple', tier: 3, apply: hiddenSubset(3) },
  { name: 'x-wing', tier: 3, apply: fish(2) },
  { name: 'xy-wing', tier: 4, apply: xyWing },
  { name: 'swordfish', tier: 4, apply: fish(3) }
];

const UNSOLVED_TIER = 5;

// onStep(techniqueName, { values, candidates }) is called after every step.
export function gradePuzzle(givens, onStep) {
  const state = {
    values: givens.slice(),
    candidates: givens.map((_, cell) => candidatesFor(givens, cell))
  };
  let tier = 1;

  while (state.values.includes(0)) {
    const technique = TECHNIQUES.find(({ apply }) => apply(state));
    if (!technique) return UNSOLVED_TIER;
    tier = Math.max(tier, technique.tier);
    onStep?.(technique.name, state);
  }
  return tier;
}
