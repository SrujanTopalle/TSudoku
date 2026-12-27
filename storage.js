// The unfinished game and the statistics, kept on the phone.
import { SAVE_VERSION } from './game.js';
import { DIFFICULTIES } from './generator.js';
import { isValidSolution } from './solver.js';

const GAME_KEY = 'sudoku-game';
const STATS_KEY = 'sudoku-stats';

// Each function takes a storage object only so that tests can pass their own.
// Storage can fail (full or blocked), which must never stop the game.

const isWhole = (number, min, max = Number.MAX_SAFE_INTEGER) =>
  Number.isInteger(number) && number >= min && number <= max;
const isDigit = (number) => isWhole(number, 0, 9);
const isNoteMask = (number) => isWhole(number, 0, 511);
const isGrid = (list, isValid) => Array.isArray(list) && list.length === 81 && list.every(isValid);

// May throw on badly shaped data, which also counts as damaged.
function isSavedGame(game) {
  const { settings, givens, solution, values, notes, hinted, undo } = game;
  // Games saved before hints could be disabled have no hintsDisabled.
  const { timeLimitMs, notesDisabled, hintsDisabled = false, mistakeLimit } = settings;

  return game.version === SAVE_VERSION &&
    typeof game.id === 'string' &&
    DIFFICULTIES.includes(game.difficulty) &&
    ['playing', 'paused'].includes(game.status) &&
    typeof notesDisabled === 'boolean' &&
    typeof hintsDisabled === 'boolean' &&
    (mistakeLimit === null || isWhole(mistakeLimit, 1, 10)) &&
    isWhole(game.mistakes, 0) &&
    isWhole(game.hintsUsed, 0, 81) &&
    isWhole(game.elapsedMs, 0) &&
    (timeLimitMs === null || (isWhole(timeLimitMs, 1) && game.elapsedMs < timeLimitMs)) &&
    isGrid(solution, isDigit) && isValidSolution(solution) &&
    isGrid(givens, (given, i) => given === 0 || given === solution[i]) &&
    isGrid(values, (value, i) => isDigit(value) && (!givens[i] || value === givens[i])) &&
    isGrid(notes, isNoteMask) &&
    isGrid(hinted, (hint, i) => typeof hint === 'boolean' && (!hint || values[i] === solution[i])) &&
    Array.isArray(undo) && undo.every((step) => step.every((saved) =>
      isWhole(saved.cell, 0, 80) && !givens[saved.cell] &&
      isDigit(saved.value) && isNoteMask(saved.notes)));
}

// Returns false if the phone refused to store the value.
function write(key, value, storage) {
  try {
    (storage ?? localStorage).setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export const saveGame = (game, storage) => write(GAME_KEY, game, storage);

export function clearGame(storage) {
  try {
    (storage ?? localStorage).removeItem(GAME_KEY);
  } catch {
    // Nothing can be stored either, so there is nothing to remove.
  }
}

// `damaged` is true when a saved game existed but had to be thrown away.
export function loadGame(storage) {
  let text = null;
  try {
    text = (storage ?? localStorage).getItem(GAME_KEY);
  } catch {
    // Treated the same as having no saved game.
  }
  if (text === null) return { game: null, damaged: false };

  try {
    const game = JSON.parse(text);
    if (isSavedGame(game)) return { game, damaged: false };
  } catch {
    // Falls through to removal.
  }
  clearGame(storage);
  return { game: null, damaged: true };
}

const emptyStats = () => ({
  lastGameId: null,
  levels: Object.fromEntries(DIFFICULTIES.map((level) => [level, { won: 0, bestMs: null }]))
});

export const saveStats = (stats, storage) => write(STATS_KEY, stats, storage);

// Anything missing or unreadable is left at its starting value.
export function loadStats(storage) {
  const stats = emptyStats();
  try {
    const saved = JSON.parse((storage ?? localStorage).getItem(STATS_KEY));
    for (const level of DIFFICULTIES) {
      const { won, bestMs } = saved.levels[level] ?? {};
      if (isWhole(won, 0)) stats.levels[level].won = won;
      if (isWhole(bestMs, 0)) stats.levels[level].bestMs = bestMs;
    }
    if (typeof saved.lastGameId === 'string') stats.lastGameId = saved.lastGameId;
  } catch {
    // No statistics yet, or they cannot be read.
  }
  return stats;
}

// Returns new statistics without saving them. A game is only ever counted once.
export function recordWin(stats, game) {
  if (game.status !== 'won' || stats.lastGameId === game.id) return { stats, isNewBest: false };

  const level = stats.levels[game.difficulty];
  const isNewBest = game.hintsUsed === 0 &&
    (level.bestMs === null || game.elapsedMs < level.bestMs);

  return {
    isNewBest,
    stats: {
      lastGameId: game.id,
      levels: {
        ...stats.levels,
        [game.difficulty]: {
          won: level.won + 1,
          bestMs: isNewBest ? game.elapsedMs : level.bestMs
        }
      }
    }
  };
}
