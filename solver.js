// Cells are numbered row * 9 + column. Candidate masks use one bit per digit.
const ALL_DIGITS = 0x1ff;
const NINE = [0, 1, 2, 3, 4, 5, 6, 7, 8];
const SIZES = Array.from({ length: 512 }, (_, mask) => mask.toString(2).split('1').length - 1);

export const bit = (digit) => 1 << (digit - 1);
export const bitCount = (mask) => SIZES[mask];
export const digitsIn = (mask) => NINE.map((i) => i + 1).filter((digit) => mask & bit(digit));

// Rows are units 0-8, columns 9-17 and boxes 18-26.
export const UNITS = [
  ...NINE.map((row) => NINE.map((i) => row * 9 + i)),
  ...NINE.map((column) => NINE.map((i) => i * 9 + column)),
  ...NINE.map((box) => NINE.map((i) =>
    (Math.floor(box / 3) * 3 + Math.floor(i / 3)) * 9 + (box % 3) * 3 + (i % 3)))
];

const UNITS_OF = Array.from({ length: 81 }, (_, cell) =>
  UNITS.map((_, index) => index).filter((index) => UNITS[index].includes(cell)));

export const PEERS = Array.from({ length: 81 }, (_, cell) =>
  [...new Set(UNITS_OF[cell].flatMap((index) => UNITS[index]))].filter((other) => other !== cell));

export function shuffle(items, rng) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

export function candidatesFor(grid, cell) {
  if (grid[cell]) return 0;
  let mask = ALL_DIGITS;
  for (const peer of PEERS[cell]) {
    if (grid[peer]) mask &= ~bit(grid[peer]);
  }
  return mask;
}

export function isValidSolution(grid) {
  return grid.length === 81 &&
    UNITS.every((unit) => unit.reduce((mask, cell) => mask | bit(grid[cell]), 0) === ALL_DIGITS);
}

export function solve(grid, { limit = 2, rng = null } = {}) {
  const work = grid.slice();
  const used = new Array(UNITS.length).fill(0);

  for (let cell = 0; cell < 81; cell++) {
    if (!work[cell]) continue;
    for (const unit of UNITS_OF[cell]) {
      if (used[unit] & bit(work[cell])) return { count: 0, solution: null };
      used[unit] |= bit(work[cell]);
    }
  }

  let count = 0;
  let solution = null;

  function search() {
    let best = -1;
    let bestMask = 0;
    let bestSize = 10;
    for (let cell = 0; cell < 81 && bestSize > 1; cell++) {
      if (work[cell]) continue;
      const [row, column, box] = UNITS_OF[cell];
      const mask = ALL_DIGITS & ~(used[row] | used[column] | used[box]);
      if (bitCount(mask) < bestSize) {
        best = cell;
        bestMask = mask;
        bestSize = bitCount(mask);
      }
    }

    if (best === -1) {
      count++;
      solution ??= work.slice();
      return;
    }

    const digits = digitsIn(bestMask);
    if (rng) shuffle(digits, rng);
    for (const digit of digits) {
      work[best] = digit;
      for (const unit of UNITS_OF[best]) used[unit] |= bit(digit);
      search();
      for (const unit of UNITS_OF[best]) used[unit] &= ~bit(digit);
      work[best] = 0;
      if (count >= limit) return;
    }
  }

  search();
  return { count, solution };
}
