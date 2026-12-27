// Draws the game and turns taps into actions. The rules themselves live in game.js.
import { formatTime } from './clock.js';
import { button, element } from './dom.js';
import { completedDigits, isLocked } from './game.js';
import { findHint, revealedStage } from './hint.js';
import { PEERS, bit, digitsIn } from './solver.js';

const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const URGENT_MS = 30000;

export function createGameScreen(container, { onAction, onMenu, onPause, onResume }) {
  let game = null;
  let selected = null;
  let notesOn = false;
  let hint = null;
  let hintStage = 0;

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
      // The hint decides what is marked while it is open.
      if (hint) return;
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
  const hintButton = button('Hint', () => openHint());
  const tools = element('div', 'tools');
  tools.append(notesButton, eraseButton, undoButton, hintButton);

  // Takes the place of the buttons while a hint is open.
  const hintPanel = element('section', 'hint-panel');
  hintPanel.setAttribute('aria-live', 'polite');
  const hintTitle = element('h2');
  const hintText = element('p');
  const closeButton = button('Close', () => closeHint());
  const backButton = button('Back', () => {
    hintStage--;
    draw();
  });
  const nextButton = button('', () => advanceHint(), 'primary');
  const hintButtons = element('div', 'hint-buttons');
  hintButtons.append(closeButton, backButton, nextButton);
  hintPanel.append(hintTitle, hintText, hintButtons);

  // Takes the grid's place, so the puzzle cannot be studied while the clock is stopped.
  const pausePanel = element('div', 'pause-panel');
  pausePanel.append(element('h2', '', 'Paused'),
    button('Resume', onResume, 'primary wide'), button('Menu', onMenu, 'wide secondary'));

  container.replaceChildren(time, header, board, pausePanel, numbers, tools, hintPanel);

  function openHint() {
    hint = findHint(game);
    hintStage = 0;
    draw();
  }

  function closeHint() {
    hint = null;
    draw();
  }

  function advanceHint() {
    if (hintStage < hint.stages.length - 1) {
      hintStage++;
      draw();
    } else if (hint.mistakes) {
      for (const cell of hint.mistakes) onAction('erase', cell);
      openHint();
    } else {
      const { cell, digit } = hint;
      // Filling the number is what counts as using a hint.
      onAction('hint', cell);
      if (!hint || game.values[cell] !== digit) return;
      selected = cell;
      hint = { revealed: true, stages: [revealedStage(cell, digit)] };
      hintStage = 0;
      draw();
    }
  }

  function drawHintPanel() {
    hintPanel.hidden = !hint;
    numbers.hidden = tools.hidden = Boolean(hint);
    container.classList.toggle('hinting', Boolean(hint));
    if (!hint) return;

    const { title, text } = hint.stages[hintStage];
    hintTitle.textContent = title;
    hintText.textContent = text;
    closeButton.textContent = hint.revealed ? 'Done' : 'Close';
    backButton.hidden = hintStage === 0;
    nextButton.hidden = Boolean(hint.revealed);
    if (hintStage < hint.stages.length - 1) nextButton.textContent = 'Next';
    else if (hint.mistakes) nextButton.textContent = 'Erase';
    else nextButton.textContent = 'Show number';
  }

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
    const given = game.givens[index] !== 0;
    const wrong = value !== 0 && !isLocked(game, index);
    const marks = hint?.stages[hintStage];
    const active = marks ? null : selected;
    const selectedValue = active === null ? 0 : game.values[active];
    const [, shown, ruledOut] = marks?.notes.find(([noted]) => noted === index) ?? [];
    const notes = digitsIn(shown ?? game.notes[index]);

    cell.classList.toggle('given', given);
    cell.classList.toggle('wrong', wrong);
    cell.classList.toggle('selected', index === active);
    cell.classList.toggle('match', index !== active && value !== 0 && value === selectedValue);
    cell.classList.toggle('related', active !== null && PEERS[active].includes(index));
    cell.classList.toggle('hint-area', Boolean(marks?.area.includes(index)));
    cell.classList.toggle('hint-cause', Boolean(marks?.causes.includes(index)));
    cell.classList.toggle('hint-focus', Boolean(marks?.focus.includes(index)));
    cell.classList.toggle('hint-removal', Boolean(ruledOut));
    cell.setAttribute('aria-pressed', index === active);

    let description = 'empty';
    if (value) {
      cell.textContent = value;
      description = `${value}${wrong ? ', wrong' : ''}${given ? ', given' : ''}`;
    } else if (notes.length) {
      const layout = element('span', 'notes');
      layout.append(...DIGITS.map((digit) => element('span',
        ruledOut & bit(digit) ? 'struck' : '', notes.includes(digit) ? digit : '')));
      cell.replaceChildren(layout);
      description = `notes ${notes.join(' ')}`;
      if (ruledOut) description += `, ruled out ${digitsIn(ruledOut & shown).join(' ')}`;
    } else {
      cell.textContent = '';
    }
    cell.setAttribute('aria-label',
      `Row ${Math.floor(index / 9) + 1}, column ${(index % 9) + 1}, ${description}`);
  }

  function draw() {
    const { mistakeLimit, notesDisabled, hintsDisabled } = game.settings;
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
    hintButton.hidden = Boolean(hintsDisabled);
    drawHintPanel();
  }

  return {
    render(next) {
      if (next.id !== game?.id) {
        selected = null;
        notesOn = false;
        hint = null;
      }
      // Pausing or finishing closes an open hint.
      if (next.status !== 'playing') hint = null;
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
