import { solve, shuffle } from './solver.js';
import { gradePuzzle } from './grader.js';

// minGivens 0 means "remove as many numbers as possible".
const LEVELS = {
  easy: { minGivens: 40, tiers: [1] },
  medium: { minGivens: 32, tiers: [1] },
  hard: { minGivens: 0, tiers: [2] },
  expert: { minGivens: 0, tiers: [3, 4] },
  master: { minGivens: 0, tiers: [5] }
};

export const DIFFICULTIES = Object.keys(LEVELS);

// Removes numbers in random order while the puzzle keeps exactly one solution.
export function dig(solution, minGivens, rng) {
  const givens = solution.slice();
  let remaining = 81;
  for (const cell of shuffle([...givens.keys()], rng)) {
    if (remaining <= minGivens) break;
    const digit = givens[cell];
    givens[cell] = 0;
    if (solve(givens).count === 1) remaining--;
    else givens[cell] = digit;
  }
  return givens;
}

export function generatePuzzle(difficulty, rng = Math.random) {
  if (!Object.hasOwn(LEVELS, difficulty)) throw new Error(`Unknown difficulty: ${difficulty}`);
  const { minGivens, tiers } = LEVELS[difficulty];

  for (;;) {
    const { solution } = solve(new Array(81).fill(0), { limit: 1, rng });
    const givens = dig(solution, minGivens, rng);
    if (minGivens && givens.filter(Boolean).length > minGivens) continue;
    if (tiers.includes(gradePuzzle(givens))) return { difficulty, givens, solution };
  }
}
