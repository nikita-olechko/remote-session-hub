/** Splits out runs of the guest view's mask character so they can be drawn blurred. */
const withBlur = (child) => (typeof child === 'string' && child.includes('█')
  ? child.split(/(█+)/).filter(Boolean).map((part) => (part[0] === '█' ? el('span', { class: 'blurred', title: 'Hidden in the demo' }) : part))
  : child);

export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith('on')) node.addEventListener(key.slice(2).toLowerCase(), value);
    else if (key === 'class') node.className = value;
    else if (key in node && typeof value !== 'string') node[key] = value;
    else node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...children.flat(Infinity).flatMap(withBlur).filter((c) => c !== null && c !== undefined && c !== false));
  return node;
}

let toastTimer;
export function toast(message) {
  const node = document.getElementById('toast');
  node.textContent = message;
  node.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { node.hidden = true; }, 3500);
}

/** A highlighted note; a leading "Label:" is set in bold. */
export function noticeBox(text) {
  const at = text.indexOf(':');
  const parts = at > 0 ? [el('strong', {}, text.slice(0, at + 1)), text.slice(at + 1)] : [text];
  return el('div', { class: 'scripts-notice', role: 'note' }, ...parts);
}
