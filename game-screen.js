// Draws the game and turns taps into actions. The rules themselves live in game.js.
import { formatTime } from './clock.js';
import { button, element } from './dom.js';
import { completedDigits, isLocked } from './game.js';
import { PEERS, digitsIn } from './solver.js';

const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const URGENT_MS = 30000;

export function createGameScreen(container, { onAction, onMenu, onPause, onResume }) {
  let game = null;
  let selected = null;
  let notesOn = false;

  const time = element('p', 'time');
  time.setAttribute('role', 'timer');
  const status = element('p', 'status');
  const header = element('div', 'header');
  header.append(button('Menu', onMenu, 'menu'), status, button('Pause', onPause, 'pause'));
  const board = element('div', 'board');
  board.setAttribute('role', 'group');
  board.setAttribute('aria-label', 'Sudoku grid');

  const cells = Array.from({ length: 81 }, (_, index) => {
    const row = Math.floor(index / 9);
    const column = index % 9;
    const cell = button('', () => {
      selected = index;
      draw();
    }, 'cell');
    if (column === 2 || column === 5) cell.classList.add('box-right');
    if (row === 2 || row === 5) cell.classList.add('box-bottom');
    if (column === 8) cell.classList.add('last-column');
    if (row === 8) cell.classList.add('last-row');
    board.append(cell);
    return cell;
  });

  const numbers = element('div', 'numbers');
  const numberButtons = DIGITS.map((digit) => button(digit, () => {
    if (selected !== null) onAction(notesOn ? 'note' : 'enter', selected, digit);
  }));
  numbers.append(...numberButtons);

  const notesButton = button('Notes', () => {
    notesOn = !notesOn;
    draw();
  });
  const eraseButton = button('Erase', () => onAction('erase', selected));
  const undoButton = button('Undo', () => {
    const before = game;
    onAction('undo');
    // Select the cell that changed, so the player can see what was undone.
    let changed = before.values.findIndex((value, i) => value !== game.values[i]);
    if (changed === -1) changed = before.notes.findIndex((notes, i) => notes !== game.notes[i]);
    if (changed !== -1) {
      selected = changed;
      draw();
    }
  });
  const hintButton = button('Hint', () => onAction('hint', selected));
  const tools = element('div', 'tools');
  tools.append(notesButton, eraseButton, undoButton, hintButton);

  // Takes the grid's place, so the puzzle cannot be studied while the clock is stopped.
  const pausePanel = element('div', 'pause-panel');
  pausePanel.append(element('h2', '', 'Paused'),
    button('Resume', onResume, 'primary wide'), button('Menu', onMenu, 'wide secondary'));

  container.replaceChildren(time, header, board, pausePanel, numbers, tools);

  function drawTime() {
    const { timeLimitMs } = game.settings;
    time.hidden = timeLimitMs === null;
    container.classList.toggle('timed', !time.hidden);
    if (time.hidden) return;
    const remaining = timeLimitMs - game.elapsedMs;
    time.textContent = formatTime(remaining, { countdown: true });
    time.classList.toggle('urgent', remaining <= URGENT_MS);
  }

  function drawCell(cell, index) {
    const value = game.values[index];
    const notes = digitsIn(game.notes[index]);
    const given = game.givens[index] !== 0;
    const wrong = value !== 0 && !isLocked(game, index);
    const selectedValue = selected === null ? 0 : game.values[selected];

    cell.classList.toggle('given', given);
    cell.classList.toggle('wrong', wrong);
    cell.classList.toggle('selected', index === selected);
    cell.classList.toggle('match', index !== selected && value !== 0 && value === selectedValue);
    cell.classList.toggle('related', selected !== null && PEERS[selected].includes(index));
    cell.setAttribute('aria-pressed', index === selected);

    let description = 'empty';
    if (value) {
      cell.textContent = value;
      description = `${value}${wrong ? ', wrong' : ''}${given ? ', given' : ''}`;
    } else if (notes.length) {
      const layout = element('span', 'notes');
      layout.append(...DIGITS.map((digit) => element('span', '', notes.includes(digit) ? digit : '')));
      cell.replaceChildren(layout);
      description = `notes ${notes.join(' ')}`;
    } else {
      cell.textContent = '';
    }
    cell.setAttribute('aria-label',
      `Row ${Math.floor(index / 9) + 1}, column ${(index % 9) + 1}, ${description}`);
  }

  function draw() {
    const { mistakeLimit, notesDisabled } = game.settings;
    const paused = game.status === 'paused';
    container.classList.toggle('paused', paused);
    board.hidden = paused;
    pausePanel.hidden = !paused;
    drawTime();

    status.textContent =
      `Mistakes ${game.mistakes}${mistakeLimit === null ? '' : `/${mistakeLimit}`}`;
    cells.forEach(drawCell);

    const completed = completedDigits(game);
    numberButtons.forEach((node, i) => { node.disabled = completed.includes(i + 1); });

    const editable = selected !== null && !isLocked(game, selected);
    notesButton.hidden = notesDisabled;
    notesButton.setAttribute('aria-pressed', notesOn);
    eraseButton.disabled = !editable || !(game.values[selected] || game.notes[selected]);
    undoButton.disabled = game.undo.length === 0;
    hintButton.disabled = !editable;
  }

  return {
    render(next) {
      if (next.id !== game?.id) {
        selected = null;
        notesOn = false;
      }
      game = next;
      draw();
    },
    // Updates only the time, for the frequent ticks.
    renderTime(next) {
      game = next;
      drawTime();
    }
  };
}
