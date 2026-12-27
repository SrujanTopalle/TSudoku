import { solve, shuffle } from './solver.js';
import { ratePuzzle } from './grader.js';

// Levels are defined by what a person has to do, not only by how many numbers are given.
// minGivens 0 means "remove as many numbers as possible".
const LEVELS = {
  // Checking boxes is enough, and there are always several moves to choose from.
  easy: {
    minGivens: 48,
    accepts: (r) => r.tier === 1 && !r.needsLines && !r.needsCounting && r.fewestBoxMoves >= 6
  },
  // Rows and columns have to be checked too.
  medium: {
    minGivens: 38,
    accepts: (r) => r.tier === 1 && r.needsLines && !r.needsCounting
  },
  hard: {
    minGivens: 28,
    accepts: (r) => (r.tier === 1 && r.needsCounting) || (r.tier === 2 && r.advancedSteps <= 3)
  },
  expert: { minGivens: 0, accepts: (r) => r.tier === 2 && r.advancedSteps >= 5 },
  // Advanced patterns, but never guessing.
  master: { minGivens: 0, accepts: (r) => r.tier === 3 || r.tier === 4 }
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
  const { minGivens, accepts } = LEVELS[difficulty];

  for (;;) {
    const { solution } = solve(new Array(81).fill(0), { limit: 1, rng });
    const givens = dig(solution, minGivens, rng);
    if (minGivens && givens.filter(Boolean).length > minGivens) continue;
    if (accepts(ratePuzzle(givens))) return { difficulty, givens, solution };
  }
}
