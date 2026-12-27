// Difficulty, game options, Resume and the way into Statistics.
import { button, element, titleCase } from './dom.js';
import { percentSolved } from './game.js';
import { DIFFICULTIES } from './generator.js';
import { createWheel } from './wheel.js';

const LEVELS = DIFFICULTIES.map((value) => ({ value, label: titleCase(value) }));
const MISTAKE_LIMITS = Array.from({ length: 10 }, (_, i) => ({ value: i + 1, label: i + 1 }));
const SIXTY = Array.from({ length: 60 }, (_, i) => i);
const MIN_SECONDS = 30;

// Minutes and seconds side by side. Times under 30 seconds move up to 0:30.
function createTimeWheels() {
  const raiseToMinimum = () => {
    if (minutes.value === 0 && seconds.value < MIN_SECONDS) seconds.setValue(MIN_SECONDS);
  };
  const createPart = (label, unit, value) => createWheel({
    label,
    items: SIXTY.map((i) => ({ value: i, label: `${i} ${unit}` })),
    value,
    onChange: raiseToMinimum
  });
  const minutes = createPart('Minutes', 'min', 10);
  const seconds = createPart('Seconds', 'sec', 0);

  const row = element('div', 'time-wheels');
  row.append(minutes.element, seconds.element);

  return {
    element: row,
    refresh() {
      minutes.refresh();
      seconds.refresh();
    },
    getMs: () => Math.max(MIN_SECONDS, minutes.getValue() * 60 + seconds.getValue()) * 1000
  };
}

// An on/off row. If it has a wheel, the wheel shows only while the switch is on.
function createOption(title, wheel) {
  const card = element('div', 'option');
  const row = element('label', 'option-row');
  const input = element('input', 'switch');
  input.type = 'checkbox';
  input.autocomplete = 'off';
  input.setAttribute('role', 'switch');
  row.append(element('span', '', title), input);
  card.append(row);

  if (wheel) {
    wheel.element.hidden = true;
    card.append(wheel.element);
    input.addEventListener('change', () => {
      wheel.element.hidden = !input.checked;
      if (!input.checked) return;
      wheel.refresh();
      card.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });
  }
  return { element: card, input };
}

export function createStartScreen(container, { onStart, onResume, onStats }) {
  const difficulty = createWheel({ label: 'Difficulty', items: LEVELS, value: 'easy' });
  const mistakes = createWheel({ label: 'Mistake limit', items: MISTAKE_LIMITS, value: 3 });
  const time = createTimeWheels();
  const timer = createOption('Timer', time);
  const disableNotes = createOption('Disable notes');
  const disableHints = createOption('Disable hints');
  const mistakeLimit = createOption('Mistake limit', mistakes);

  const title = element('div', 'title');
  title.append(element('h1', '', 'Sudoku'), button('Statistics', onStats, 'stats-link'));

  const inner = element('div', 'start-inner');
  inner.append(title, difficulty.element,
    timer.element, disableNotes.element, disableHints.element, mistakeLimit.element);
  const content = element('div', 'start-content');
  content.append(inner);

  const start = button('Start game', () => onStart({
    difficulty: difficulty.getValue(),
    settings: {
      timeLimitMs: timer.input.checked ? time.getMs() : null,
      notesDisabled: disableNotes.input.checked,
      hintsDisabled: disableHints.input.checked,
      mistakeLimit: mistakeLimit.input.checked ? mistakes.getValue() : null
    }
  }), 'primary wide');

  const resume = button('', onResume, 'wide secondary');
  resume.hidden = true;

  container.prepend(content, resume, start);

  return {
    // Call whenever the screen is shown, with the unfinished game if there is one.
    refresh(unfinished) {
      resume.hidden = !unfinished;
      if (unfinished) {
        resume.textContent =
          `Resume · ${titleCase(unfinished.difficulty)} · ${percentSolved(unfinished)}% solved`;
      }
      difficulty.refresh();
      time.refresh();
      mistakes.refresh();
    }
  };
}
