// Switches between screens and connects the rules, the puzzle worker and the game screen.
import { createGame, enterNumber, eraseCell, toggleNote, undo, useHint } from './game.js';
import { createGameScreen } from './game-screen.js';

const DIFFICULTY = 'medium';
const ACTIONS = { enter: enterNumber, note: toggleNote, erase: eraseCell, hint: useHint, undo };

const startScreen = document.getElementById('start-screen');
const gameContainer = document.getElementById('game-screen');
const popup = document.getElementById('popup');
const gameScreen = createGameScreen(gameContainer, { onAction: act });

let game = null;
let worker = null;

function showScreen(screen) {
  startScreen.hidden = screen !== startScreen;
  gameContainer.hidden = screen !== gameContainer;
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
    worker.onerror = () => {
      stopWorker();
      reject(new Error('The puzzle worker failed'));
    };
    worker.postMessage({ difficulty });
  });
}

function showFailure(retry) {
  showPopup('Could not create a puzzle', '', [['Try again', retry], ['Cancel']]);
}

async function startGame() {
  showPopup('Creating puzzle…', '', [['Cancel', stopWorker]]);
  try {
    const puzzle = await requestPuzzle(DIFFICULTY);
    popup.close();
    game = createGame(puzzle);
    showScreen(gameContainer);
    gameScreen.render(game);
  } catch (error) {
    console.error(error);
    showFailure(startGame);
  }
}

function showResult() {
  const title = game.status === 'won' ? 'You solved it!' : 'Game over';
  const message = `Mistakes: ${game.mistakes} · Hints: ${game.hintsUsed}`;
  showPopup(title, message, [['New game', () => showScreen(startScreen)]]);
}

function act(action, cell, digit) {
  const next = ACTIONS[action](game, cell, digit);
  if (next === game) return;
  game = next;
  gameScreen.render(game);
  if (game.status !== 'playing') showResult();
}

// Temporary: measures Expert generation on the phone.
async function timeExpert() {
  const runs = 10;
  const times = [];
  try {
    for (let run = 1; run <= runs; run++) {
      showPopup('Timing Expert puzzles', `${run} of ${runs}`, [['Cancel', stopWorker]]);
      const start = performance.now();
      await requestPuzzle('expert');
      times.push((performance.now() - start) / 1000);
    }
    times.sort((a, b) => a - b);
    showPopup('Expert timing',
      `Typical ${times[runs / 2].toFixed(2)} s, slowest ${times[runs - 1].toFixed(2)} s`,
      [['OK']]);
  } catch (error) {
    console.error(error);
    showFailure(timeExpert);
  }
}

document.getElementById('start').addEventListener('click', startGame);
document.getElementById('time-expert').addEventListener('click', timeExpert);

navigator.serviceWorker?.register('./sw.js', { updateViaCache: 'none' })
  .catch((error) => console.error(error));
