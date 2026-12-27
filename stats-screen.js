// Games won and best time for each difficulty.
import { formatTime } from './clock.js';
import { button, element, titleCase } from './dom.js';
import { DIFFICULTIES } from './generator.js';

function tableRow(cellTag, texts) {
  const row = element('tr');
  row.append(...texts.map((text) => element(cellTag, '', text)));
  return row;
}

export function createStatsScreen(container, { onBack }) {
  const table = element('table', 'stats');
  container.replaceChildren(element('h1', '', 'Statistics'), table,
    button('Back', onBack, 'primary wide'));

  return {
    render({ levels }) {
      table.replaceChildren(
        tableRow('th', ['Difficulty', 'Won', 'Best time']),
        ...DIFFICULTIES.map((level) => {
          const { won, bestMs } = levels[level];
          return tableRow('td', [titleCase(level), won, bestMs === null ? '–' : formatTime(bestMs)]);
        }));
    }
  };
}
