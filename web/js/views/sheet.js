import { el } from '../dom.js';

/** Shows a modal sheet; returns a function that closes it. */
export function openSheet(label, ...content) {
  const root = document.getElementById('sheet-root');
  const close = () => {
    root.replaceChildren();
    document.removeEventListener('keydown', onKey);
  };
  const onKey = (event) => event.key === 'Escape' && close();
  document.addEventListener('keydown', onKey);

  const sheet = el('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': label }, ...content);
  const backdrop = el('div', { class: 'backdrop', onClick: (e) => e.target === backdrop && close() }, sheet);
  root.replaceChildren(backdrop);
  return close;
}
