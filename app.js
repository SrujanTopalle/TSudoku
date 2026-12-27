// Switches between screens and connects the rules, the clock, the puzzle worker and the screens.
import { createClock, formatTime } from './clock.js';
import {
  createGame, enterNumber, eraseCell, pause, percentSolved, resume, setElapsed, toggleNote,
  undo, useHint
} from './game.js';
import { createGameScreen } from './game-screen.js';
import { generatePuzzle } from './generator.js';
import { createStartScreen } from './start-screen.js';
import { createStatsScreen } from './stats-screen.js';
import { clearGame, loadGame, loadStats, recordWin, saveGame, saveStats } from './storage.js';

const ACTIONS = { enter: enterNumber, note: toggleNote, erase: eraseCell, hint: useHint, undo };
const TICK_MS = 250;
const SAVE_EVERY_MS = 5000;

const startContainer = document.getElementById('start-screen');
const gameContainer = document.getElementById('game-screen');
const statsContainer = document.getElementById('stats-screen');
const popup = document.getElementById('popup');
const startScreen = createStartScreen(startContainer,
  { onStart: requestStart, onResume: resumeSaved, onStats: showStats });
const gameScreen = createGameScreen(gameContainer,
  { onAction: act, onMenu: openMenu, onPause: pauseGame, onResume: resumeGame });
const statsScreen = createStatsScreen(statsContainer, { onBack: showStart });
const loaded = loadGame();

let game = null;
// What Resume returns to. Kept in memory as well, in case the phone refuses to save.
let unfinished = loaded.game;
let clock = null;
let ticker = null;
let worker = null;
let requests = 0; // Lets a cancelled puzzle request be recognised.
let warnedAboutSaving = false;

function showScreen(screen) {
  for (const container of [startContainer, gameContainer, statsContainer]) {
    container.hidden = container !== screen;
  }
}

function showStart() {
  stopClock();
  game = null;
  showScreen(startContainer);
  startScreen.refresh(unfinished);
}

function showStats() {
  statsScreen.render(loadStats());
  showScreen(statsContainer);
}

function persist() {
  unfinished = game;
  if (saveGame(game) || warnedAboutSaving) return;
  warnedAboutSaving = true;
  showPopup('Progress is not being saved',
    'Your phone would not store the game. You can keep playing.', [['OK']]);
}

function startClock() {
  clock.start();
  ticker = setInterval(syncTime, TICK_MS);
}

function stopClock() {
  clearInterval(ticker);
  clock?.stop();
}

// The first button is the main one. Every button closes the pop-up.
function showPopup(title, message, buttons) {
  const heading = document.createElement('h2');
  heading.textContent = title;
  const text = document.createElement('p');
  text.textContent = message;
  const actions = buttons.map(([label, action], index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    if (index === 0) button.className = 'primary';
    button.addEventListener('click', () => {
      popup.close();
      action?.();
    });
    return button;
  });
  popup.replaceChildren(heading, text, ...actions);
  if (!popup.open) popup.showModal();
}

// Pop-ups close only through their buttons.
popup.addEventListener('cancel', (event) => event.preventDefault());

function stopWorker() {
  requests++;
  worker?.terminate();
  worker = null;
}

function requestPuzzle(difficulty) {
  return new Promise((resolve, reject) => {
    worker ??= new Worker('./generator-worker.js', { type: 'module' });
    worker.onmessage = ({ data }) => {
      if (data.error) reject(new Error(data.error));
      else resolve(data.puzzle);
    };
    // Some browsers may not load a background worker offline. The page then makes the
    // puzzle itself, which only freezes the screen for a moment.
    worker.onerror = () => {
      stopWorker();
      const request = requests;
      // The short wait lets the "Creating puzzle" message appear first.
      setTimeout(() => {
        if (request !== requests) return;
        try {
          resolve(generatePuzzle(difficulty));
        } catch (error) {
          reject(error);
        }
      }, 50);
    };
    worker.postMessage({ difficulty });
  });
}

function showFailure(retry) {
  showPopup('Could not create a puzzle', '', [['Try again', retry], ['Cancel']]);
}

// An unfinished game is replaced only once the new puzzle is ready.
function requestStart(choice) {
  if (!unfinished) {
    startGame(choice);
    return;
  }
  showPopup('Replace your unfinished game?', 'Its progress will be lost.',
    [['Keep it'], ['Replace', () => startGame(choice)]]);
}

async function startGame(choice) {
  showPopup('Creating puzzle…', '', [['Cancel', stopWorker]]);
  try {
    const puzzle = await requestPuzzle(choice.difficulty);
    popup.close();
    game = createGame(puzzle, choice.settings);
    clock = createClock(game.elapsedMs);
    showScreen(gameContainer);
    gameScreen.render(game);
    startClock();
    persist();
    // The app may have been put away while the puzzle was being made.
    if (document.hidden) pauseGame();
  } catch (error) {
    console.error(error);
    showFailure(() => startGame(choice));
  }
}

// A resumed game waits on the pause screen, so the clock does not start by itself.
function resumeSaved() {
  game = unfinished.status === 'playing' ? pause(unfinished) : unfinished;
  clock = createClock(game.elapsedMs);
  showScreen(gameContainer);
  gameScreen.render(game);
}

function showResult({ isNewBest, unsaved }) {
  const timed = game.settings.timeLimitMs !== null;
  const mistakes = `Mistakes: ${game.mistakes}`;
  const solved = `Solved: ${percentSolved(game)}%`;
  const [title, lines] = {
    won: ['You solved it!', [
      timed && `Time: ${formatTime(game.elapsedMs)}`,
      mistakes,
      !game.settings.hintsDisabled && `Hints used: ${game.hintsUsed}`,
      isNewBest && 'New best time!',
      unsaved && 'This win could not be saved.'
    ]],
    'lost-mistakes': ['Mistake limit reached', [mistakes, solved]],
    'lost-time': ['Time’s up', [mistakes, solved]]
  }[game.status];
  showPopup(title, lines.filter(Boolean).join('\n'), [['New game', showStart]]);
}

function finish() {
  stopClock();
  const result = { isNewBest: false, unsaved: false };
  if (game.status === 'won') {
    // Recorded before the saved game is cleared. If the app closes in between,
    // the game ID stops the same win being counted twice.
    const { stats, isNewBest } = recordWin(loadStats(), game);
    result.isNewBest = isNewBest;
    result.unsaved = !saveStats(stats);
  }
  unfinished = null;
  clearGame();
  gameScreen.render(game);
  showResult(result);
}

// Brings the playing time up to date, which can end the game.
function syncTime() {
  if (game?.status !== 'playing') return;
  game = setElapsed(game, clock.read());
  gameScreen.renderTime(game);
  if (game.status !== 'playing') finish();
  else if (game.elapsedMs - unfinished.elapsedMs >= SAVE_EVERY_MS) persist();
}

function pauseGame() {
  syncTime();
  if (game?.status !== 'playing') return;
  stopClock();
  game = pause(game);
  gameScreen.render(game);
  persist();
}

function resumeGame() {
  if (game?.status !== 'paused') return;
  game = resume(game);
  gameScreen.render(game);
  startClock();
}

// Leaving saves the game, so there is nothing to confirm.
function openMenu() {
  pauseGame();
  // The time may have run out just now, in which case the results are showing.
  if (game.status === 'paused') showStart();
}

function act(action, cell, digit) {
  syncTime();
  const next = ACTIONS[action](game, cell, digit);
  if (next === game) return;
  game = next;
  if (game.status !== 'playing') {
    finish();
    return;
  }
  gameScreen.render(game);
  persist();
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) pauseGame();
});
window.addEventListener('pagehide', pauseGame);

// Left behind by the test page this app started as.
try {
  localStorage.removeItem('sudoku-test-value');
} catch {
  // Storage is blocked, so there is nothing to remove.
}

showStart();
if (loaded.damaged) {
  showPopup('Saved game could not be opened', 'It was damaged, so it has been removed.',
    [['OK']]);
}

navigator.serviceWorker?.register('./sw.js', { updateViaCache: 'none' })
  .catch((error) => console.error(error));
