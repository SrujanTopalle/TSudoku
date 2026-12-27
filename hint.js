// Turns the easiest next move into a short lesson: where to look, why, then the number.
//
// Returns { stages, cell, digit }, or { stages, mistakes } when wrong numbers come first.
// Each stage has a title, a text and what to mark on the grid:
//   area     cells to shade
//   focus    cells the text calls green
//   causes   cells the text calls yellow
//   notes    [cell, candidates, ruledOut] as digit masks
import { isLocked } from './game.js';
import { applyStep, createState, findStep, isValidStep } from './grader.js';
import { UNITS, PEERS, bit, bitCount, digitsIn } from './solver.js';

const TITLES = {
  'naked single': 'Only one number fits',
  'locked candidates': 'Locked candidates',
  'naked pair': 'Naked pair',
  'hidden pair': 'Hidden pair',
  'naked triple': 'Naked triple',
  'hidden triple': 'Hidden triple',
  'x-wing': 'X-Wing',
  'xy-wing': 'XY-Wing',
  swordfish: 'Swordfish'
};

const unitName = (index) => ['row', 'column', 'box'][Math.floor(index / 9)];
// The two hidden singles are named after what is being scanned.
const nameOf = ({ technique, units }) => TITLES[technique] ?? `Scan the ${unitName(units[0])}`;
const cellsOf = (indexes) => [...new Set(indexes.flatMap((index) => UNITS[index]))];
const listed = (items) => (items.length < 2
  ? items.join('')
  : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);

const stage = (title, text, marks) =>
  ({ title, text, area: [], focus: [], causes: [], notes: [], ...marks });

function holdsUp(values, steps) {
  const state = createState(values);
  return steps.every((step) => {
    if (!isValidStep(state, step)) return false;
    applyStep(state, step);
    return true;
  });
}

// The steps up to the first one that places a number, without any it does not depend on.
export function findChain(values) {
  const state = createState(values);
  const steps = [];
  do {
    const step = findStep(state);
    if (!step) return null;
    steps.push(step);
    applyStep(state, step);
  } while (!steps.at(-1).placement);

  let needed = steps;
  for (let i = steps.length - 2; i >= 0; i--) {
    const trial = needed.filter((step) => step !== steps[i]);
    if (holdsUp(values, trial)) needed = trial;
  }
  return needed;
}

// A few filled cells which between them rule `digit` out of as many of `cells` as possible.
function blockers(values, cells, digit) {
  const sources = [...values.keys()].filter((cell) => values[cell] === digit);
  let remaining = cells.filter((cell) => !values[cell]);
  const chosen = [];
  for (;;) {
    let best = null;
    let covered = [];
    for (const source of sources) {
      const seen = remaining.filter((cell) => PEERS[source].includes(cell));
      if (seen.length > covered.length) [best, covered] = [source, seen];
    }
    if (best === null) return { cells: chosen, unexplained: remaining.length };
    chosen.push(best);
    remaining = remaining.filter((cell) => !covered.includes(cell));
  }
}

const isLastGap = (values, step) =>
  step.units.length === 1 && UNITS[step.units[0]].filter((cell) => !values[cell]).length === 1;

function whereStage(values, step, title) {
  const { technique, units, pattern, digits } = step;
  const name = units.length ? unitName(units[0]) : '';
  const shaded = { area: cellsOf(units) };

  if (step.placement) {
    if (technique === 'naked single') {
      return stage(title, 'Look at the green cell. Which numbers could still go there?',
        { focus: pattern });
    }
    const text = isLastGap(values, step)
      ? `The shaded ${name} has only one empty cell.`
      : `Look at the shaded ${name}. One of its missing numbers has only one place to go.`;
    return stage(title, text, shaded);
  }

  switch (technique) {
    case 'locked candidates':
      return stage(title, `Look at where the ${digits[0]} can go in the shaded ${name}.`,
        { area: UNITS[units[0]] });
    case 'naked pair':
    case 'naked triple':
      return stage(title,
        `Look at the empty cells in the shaded ${name}. Some have very few choices.`, shaded);
    case 'hidden pair':
    case 'hidden triple':
      return stage(title, `Look at where ${listed(digits)} can go in the shaded ${name}.`, shaded);
    case 'xy-wing':
      return stage(title, 'Look at the three green cells. Each has only two possible numbers.',
        { focus: pattern });
    default:
      return stage(title, `Look at where the ${digits[0]} can go in the shaded ${name}s.`, shaded);
  }
}

// `before` is the state the step starts from, and `values` the numbers really on the grid.
function singleStage(values, before, step, title) {
  const { technique, units, placement: { cell, digit } } = step;

  if (technique === 'naked single') {
    const causes = new Map();
    for (const peer of PEERS[cell]) {
      if (values[peer] && !causes.has(values[peer])) causes.set(values[peer], peer);
    }
    const seen = [...causes.keys()].sort();
    const text = seen.length === 8
      ? `Its row, column and box already have ${listed(seen)} (yellow). One number is left.`
      : `Its row, column and box already have ${listed(seen)} (yellow), and the earlier ` +
        'steps rule out more. One number is left.';
    return stage(title, text, { focus: [cell], causes: [...causes.values()] });
  }

  const name = unitName(units[0]);
  if (isLastGap(values, step)) {
    return stage(title, `The green cell is the only gap. Which number is missing from this ${name}?`,
      { area: UNITS[units[0]], focus: [cell] });
  }

  const others = UNITS[units[0]].filter((other) => other !== cell);
  const { cells, unexplained } = blockers(before.values, others, digit);
  let reason = `The yellow ${digit}s rule out`;
  if (unexplained) {
    reason = cells.length
      ? `The yellow ${digit}s and the earlier steps rule out`
      : 'The earlier steps rule out';
  }
  return stage(title,
    `${reason} every other empty cell in this ${name}. ` +
    `Only the green cell is left for the ${digit}.`,
    { area: UNITS[units[0]], focus: [cell], causes: cells });
}

function removalText(before, step) {
  const { technique, units, cover, pattern, digits, removals } = step;
  const [digit] = digits;
  const name = units.length ? unitName(units[0]) : '';
  const count = pattern.length === 2 ? 'two' : 'three';

  switch (technique) {
    case 'locked candidates': {
      const other = unitName(units[1]);
      return `In this ${name}, ${digit} only fits in the green cells, and they share a ${other}. ` +
        `So cross ${digit} out from the rest of that ${other}.`;
    }
    case 'naked pair':
    case 'naked triple':
      return `The ${count} green cells only have ${listed(digits)} between them. They will use ` +
        `these up, so cross them out from the other cells in this ${name}.`;
    case 'hidden pair':
    case 'hidden triple':
      return `In this ${name}, ${listed(digits)} only fit in the green cells. ` +
        'So cross out every other number in those cells.';
    case 'xy-wing': {
      const [pivot] = pattern;
      const [first, second] = digitsIn(before.candidates[pivot]);
      return `Start with the green cell that is ${first} or ${second}. Whichever it is, one of ` +
        `the other two must then be ${digit}. So cross ${digit} out where a cell sees both of them.`;
    }
    default: {
      const crossing = unitName(cover[0]);
      const many = removals.cells.length > 1 ? 'the red cells' : 'the red cell';
      return `In the shaded ${name}s, ${digit} only fits in the same ${count} ${crossing}s ` +
        `(green). Those ${crossing}s get their ${digit} there, so cross it out in ${many}.`;
    }
  }
}

function removalStage(before, step, title) {
  const { units, cover = [], pattern, digits, removals } = step;
  // For single-digit patterns the other candidates would only be clutter.
  const oneDigit = ['locked candidates', 'x-wing', 'swordfish'].includes(step.technique);
  const shown = (cell) => (oneDigit
    ? before.candidates[cell] & bit(digits[0])
    : before.candidates[cell]);

  return stage(title, removalText(before, step), {
    area: cellsOf([...units, ...cover]),
    focus: pattern,
    notes: [...new Set([...pattern, ...removals.cells])]
      .map((cell) => [cell, shown(cell), removals.cells.includes(cell) ? removals.mask : 0])
  });
}

export const revealedStage = (cell, digit) =>
  stage('Answer', `So the green cell is ${digit}.`, { focus: [cell] });

export function findHint(game) {
  const { values } = game;

  const mistakes = [...values.keys()].filter((cell) => values[cell] && !isLocked(game, cell));
  if (mistakes.length) {
    const text = mistakes.length === 1
      ? 'The number in the green cell is wrong. Erase it first, or it will mislead you.'
      : `The numbers in the ${mistakes.length} green cells are wrong. ` +
        'Erase them first, or they will mislead you.';
    return { mistakes, stages: [stage('Fix this first', text, { focus: mistakes })] };
  }

  const chain = findChain(values);
  if (!chain) {
    // Only possible with puzzles that no technique here can finish.
    const state = createState(values);
    const choices = (cell) => bitCount(state.candidates[cell]) || 10;
    const cell = [...values.keys()].reduce((best, i) => (choices(i) < choices(best) ? i : best));
    return {
      cell,
      digit: game.solution[cell],
      stages: [stage('Beyond these techniques',
        'This move needs more advanced reasoning than hints can explain. ' +
        'You can still see the number for the green cell.', { focus: [cell] })]
    };
  }

  const state = createState(values);
  const titleOf = (step, i) =>
    nameOf(step) + (chain.length > 1 ? ` · step ${i + 1} of ${chain.length}` : '');
  const stages = [whereStage(values, chain[0], titleOf(chain[0], 0))];

  chain.forEach((step, i) => {
    stages.push(step.placement
      ? singleStage(values, state, step, titleOf(step, i))
      : removalStage(state, step, titleOf(step, i)));
    applyStep(state, step);
  });

  return { ...chain.at(-1).placement, stages };
}
