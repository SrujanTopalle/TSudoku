// An Apple-style picker: a short scrolling list whose centre row is the value.
import { element } from './dom.js';

const ROW_HEIGHT = 44; // Must match .wheel-row in styles.css.

let wheelCount = 0;

export function createWheel({ label, items, value, onChange }) {
  const wheel = element('div', 'wheel');
  const list = element('div', 'wheel-list');
  list.tabIndex = 0;
  list.setAttribute('role', 'listbox');
  list.setAttribute('aria-label', label);

  const id = `wheel-${++wheelCount}`;
  let index = Math.max(0, items.findIndex((item) => item.value === value));
  let settleTimer;

  const rows = items.map((item, i) => {
    const row = element('div', 'wheel-row');
    row.id = `${id}-${i}`;
    row.setAttribute('role', 'option');
    row.append(element('span', '', item.label));
    row.addEventListener('click', () => scrollToRow(i));
    return row;
  });
  list.append(...rows);
  wheel.append(list);

  const clamp = (i) => Math.min(items.length - 1, Math.max(0, i));

  // A hidden list always reports position 0, so fall back to the remembered row.
  const centredRow = () =>
    (list.clientHeight ? clamp(Math.round(list.scrollTop / ROW_HEIGHT)) : index);

  function mark() {
    rows.forEach((row, i) => row.setAttribute('aria-selected', i === index));
    list.setAttribute('aria-activedescendant', rows[index].id);
  }

  function select(next) {
    if (next === index) return;
    index = next;
    mark();
    onChange?.(items[index].value);
  }

  function scrollToRow(next) {
    select(next);
    list.scrollTo({ top: next * ROW_HEIGHT, behavior: 'smooth' });
  }

  // Puts the list back on the remembered row after it has been hidden.
  function refresh() {
    list.scrollTop = index * ROW_HEIGHT;
  }

  list.addEventListener('scroll', () => {
    clearTimeout(settleTimer);
    settleTimer = setTimeout(() => select(centredRow()), 100);
  }, { passive: true });

  list.addEventListener('keydown', (event) => {
    const target = {
      ArrowUp: index - 1, ArrowDown: index + 1, Home: 0, End: items.length - 1
    }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    scrollToRow(clamp(target));
  });

  mark();

  return {
    element: wheel,
    refresh,
    // The last settled value, without reading the live position.
    get value() {
      return items[index].value;
    },
    getValue() {
      // Read the live position, in case the wheel is still moving.
      select(centredRow());
      return items[index].value;
    },
    setValue(next) {
      const found = items.findIndex((item) => item.value === next);
      if (found === -1) return;
      index = found;
      mark();
      refresh();
    }
  };
}
