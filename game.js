// The rules of play. Every action returns a new game, or the same object if nothing changed.
import { PEERS, bit } from './solver.js';

export const SAVE_VERSION = 1;

export function createGame(
  { difficulty, givens, solution },
  { timeLimitMs = null, notesDisabled = false, hintsDisabled = false, mistakeLimit = null } = {}
) {
  return {
    version: SAVE_VERSION,
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`,
    difficulty,
    settings: { timeLimitMs, notesDisabled, hintsDisabled, mistakeLimit },
    givens: givens.slice(),
    solution: solution.slice(),
    values: givens.slice(),
    notes: new Array(81).fill(0),
    hinted: new Array(81).fill(false),
    mistakes: 0,
    hintsUsed: 0,
    elapsedMs: 0,
    undo: [],
    status: 'playing'
  };
}

// Given, hinted and correctly filled cells all hold the right digit.
export const isLocked = (game, cell) => game.values[cell] === game.solution[cell];

const canChange = (game, cell) =>
  game.status === 'playing' && Number.isInteger(cell) && !isLocked(game, cell);

const copy = (game) => ({ ...game, values: game.values.slice(), notes: game.notes.slice() });

const snapshot = (game, cell) => ({ cell, value: game.values[cell], notes: game.notes[cell] });

// Fills in the right digit, tidies related notes and returns the previous contents for Undo.
function placeCorrect(next, cell) {
  const digit = next.solution[cell];
  const peers = PEERS[cell].filter((peer) => next.notes[peer] & bit(digit));
  const before = [cell, ...peers].map((changed) => snapshot(next, changed));

  next.values[cell] = digit;
  next.notes[cell] = 0;
  for (const peer of peers) next.notes[peer] &= ~bit(digit);
  if (next.values.every((value, i) => value === next.solution[i])) next.status = 'won';
  return before;
}

export function enterNumber(game, cell, digit) {
  if (!canChange(game, cell) || game.values[cell] === digit) return game;
  const next = copy(game);

  if (digit === game.solution[cell]) {
    next.undo = [...game.undo, placeCorrect(next, cell)];
    return next;
  }

  const { mistakeLimit } = game.settings;
  next.undo = [...game.undo, [snapshot(game, cell)]];
  next.values[cell] = digit;
  next.mistakes++;
  if (mistakeLimit !== null && next.mistakes >= mistakeLimit) next.status = 'lost-mistakes';
  return next;
}

export function toggleNote(game, cell, digit) {
  if (!canChange(game, cell) || game.settings.notesDisabled || game.values[cell]) return game;
  const next = copy(game);
  next.notes[cell] ^= bit(digit);
  next.undo = [...game.undo, [snapshot(game, cell)]];
  return next;
}

export function eraseCell(game, cell) {
  if (!canChange(game, cell) || !(game.values[cell] || game.notes[cell])) return game;
  const next = copy(game);
  // A wrong number goes first, so the notes behind it come back.
  if (next.values[cell]) next.values[cell] = 0;
  else next.notes[cell] = 0;
  next.undo = [...game.undo, [snapshot(game, cell)]];
  return next;
}

// Stops older history from bringing back anything that contradicts a hint.
const removeFromHistory = (history, hintCell, digit) => history
  .map((step) => step
    .filter(({ cell }) => cell !== hintCell)
    .map((saved) => (PEERS[hintCell].includes(saved.cell)
      ? { ...saved, notes: saved.notes & ~bit(digit) }
      : saved)))
  .filter((step) => step.length);

export function useHint(game, cell) {
  if (!canChange(game, cell) || game.settings.hintsDisabled) return game;
  const next = copy(game);
  next.hinted = game.hinted.slice();
  next.hinted[cell] = true;
  next.hintsUsed++;
  next.undo = removeFromHistory(game.undo, cell, game.solution[cell]);
  placeCorrect(next, cell);
  return next;
}

export function undo(game) {
  if (game.status !== 'playing' || !game.undo.length) return game;
  const next = copy(game);
  next.undo = game.undo.slice();

  // A hint can leave steps with nothing left to reverse, so carry on past them.
  let changed = false;
  while (!changed && next.undo.length) {
    for (const { cell, value, notes } of next.undo.pop()) {
      changed ||= next.values[cell] !== value || next.notes[cell] !== notes;
      next.values[cell] = value;
      next.notes[cell] = notes;
    }
  }
  return next;
}

export function setElapsed(game, ms) {
  if (game.status !== 'playing' || ms <= game.elapsedMs) return game;
  const { timeLimitMs } = game.settings;
  if (timeLimitMs !== null && ms >= timeLimitMs) {
    return { ...game, elapsedMs: timeLimitMs, status: 'lost-time' };
  }
  return { ...game, elapsedMs: ms };
}

export const pause = (game) =>
  (game.status === 'playing' ? { ...game, status: 'paused' } : game);

export const resume = (game) =>
  (game.status === 'paused' ? { ...game, status: 'playing' } : game);

export function percentSolved(game) {
  const empty = [...game.givens.keys()].filter((cell) => !game.givens[cell]);
  const solved = empty.filter((cell) => isLocked(game, cell) && !game.hinted[cell]);
  return Math.floor((100 * solved.length) / empty.length);
}

export const completedDigits = (game) => [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((digit) =>
  game.values.filter((value, cell) => value === digit && isLocked(game, cell)).length === 9);
