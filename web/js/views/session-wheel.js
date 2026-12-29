import { el } from '../dom.js';
import { WINDOW_MS } from '../sessions.js';
import { formatWhen, relative } from '../time.js';

const SVG = 'http://www.w3.org/2000/svg';
const SIZE = 240;
const C = SIZE / 2;
const RING = 92;
const DAY_MS = 24 * 60 * 60 * 1000;
const MATCH_MS = 60 * 1000;

function svg(tag, attrs = {}, ...children) {
  const node = document.createElementNS(SVG, tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (key.startsWith('on')) node.addEventListener(key.slice(2).toLowerCase(), value);
    else node.setAttribute(key, value);
  }
  node.append(...children);
  return node;
}

/** Clockwise angle of a time of day on a 24-hour dial, midnight at the top. */
const angleOf = (date) => ((date.getHours() + date.getMinutes() / 60) / 24) * 2 * Math.PI;
const point = (angle, r) => [C + r * Math.sin(angle), C - r * Math.cos(angle)];

function arc(from, to, r) {
  const span = (to.getTime() - from.getTime()) / DAY_MS;
  const [x1, y1] = point(angleOf(from), r);
  const [x2, y2] = point(angleOf(from) + span * 2 * Math.PI, r);
  return `M ${x1} ${y1} A ${r} ${r} 0 ${span > 0.5 ? 1 : 0} 1 ${x2} ${y2}`;
}

const timeLabel = (date) => date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

/**
 * A 24-hour dial of the predicted session windows. Each upcoming window's start is a button;
 * picking one calls `onPick(date)`. `update(selected)` highlights the window starting then.
 */
export function sessionWheel(windows, onPick) {
  const now = new Date();
  const horizon = new Date(now.getTime() + DAY_MS - MATCH_MS);
  const upcoming = windows.filter((w) => !w.current);
  const clip = (w) => ({ from: w.start < now ? now : w.start, to: w.end > horizon ? horizon : w.end });

  const ticks = Array.from({ length: 24 }, (_, h) => {
    const [x1, y1] = point((h / 24) * 2 * Math.PI, RING + 14);
    const [x2, y2] = point((h / 24) * 2 * Math.PI, RING + (h % 6 ? 17 : 21));
    return svg('line', { x1, y1, x2, y2, class: 'wheel-tick' });
  });
  const hourLabels = [0, 6, 12, 18].map((h) => {
    const [x, y] = point((h / 24) * 2 * Math.PI, RING - 26);
    return svg('text', { x, y, class: 'wheel-hour', 'text-anchor': 'middle', 'dominant-baseline': 'central' }, String(h).padStart(2, '0'));
  });
  const segments = windows.map((w, i) => {
    const { from, to } = clip(w);
    return to > from ? svg('path', { d: arc(from, to, RING), class: `wheel-window ${w.current ? 'current' : i % 2 ? 'odd' : 'even'}` }) : null;
  }).filter(Boolean);
  const [hx1, hy1] = point(angleOf(now), RING - 14);
  const [hx2, hy2] = point(angleOf(now), RING + 22);
  const nowHand = svg('line', { x1: hx1, y1: hy1, x2: hx2, y2: hy2, class: 'wheel-now' }, svg('title', {}, 'Now'));

  const centerTitle = svg('text', { x: C, y: C - 8, class: 'wheel-center-title', 'text-anchor': 'middle' });
  const centerSub = svg('text', { x: C, y: C + 12, class: 'wheel-center-sub', 'text-anchor': 'middle' });

  const markers = upcoming.map((w, i) => {
    const [x, y] = point(angleOf(w.start), RING);
    const label = `Session ${i + 1} starts ${formatWhen(w.start.toISOString())}`;
    return svg('g', {
      class: 'wheel-marker', role: 'button', tabindex: '0', 'aria-label': label,
      onClick: () => onPick(w.start),
      onKeydown: (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onPick(w.start)),
    }, svg('title', {}, label), svg('circle', { cx: x, cy: y, r: 11 }), svg('text', { x, y, 'text-anchor': 'middle', 'dominant-baseline': 'central' }, String(i + 1)));
  });

  const chips = upcoming.map((w, i) => el('button', {
    type: 'button', class: 'chip session-chip', onClick: () => onPick(w.start),
  }, `${i + 1} · ${timeLabel(w.start)}`));

  const dial = svg('svg', { viewBox: `0 0 ${SIZE} ${SIZE}`, class: 'wheel', role: 'group', 'aria-label': 'Session windows over the next 24 hours' },
    svg('circle', { cx: C, cy: C, r: RING, class: 'wheel-track' }),
    ...ticks, ...hourLabels, ...segments, nowHand, ...markers, centerTitle, centerSub);

  function update(selected) {
    const index = selected ? upcoming.findIndex((w) => Math.abs(w.start - selected) < MATCH_MS) : -1;
    markers.forEach((m, i) => m.classList.toggle('selected', i === index));
    chips.forEach((c, i) => c.setAttribute('aria-pressed', String(i === index)));
    const current = windows.find((w) => w.current);
    if (index >= 0) {
      centerTitle.textContent = `Session ${index + 1}`;
      centerSub.textContent = `${timeLabel(upcoming[index].start)} · ${relative(upcoming[index].start.toISOString())}`;
    } else {
      centerTitle.textContent = current ? 'Window resets' : 'No window running';
      centerSub.textContent = current ? `${timeLabel(current.end)} · ${relative(current.end.toISOString())}` : 'Next one starts now';
    }
  }

  const legend = el('div', { class: 'hint' }, `Windows last ${WINDOW_MS / 3_600_000} h; each starts 2 min after the previous one resets, held back when needed to keep the connector's reset times. Tap a start to schedule it there.`);
  return { node: el('div', { class: 'session-wheel' }, dial, el('div', { class: 'chips' }, chips), legend), update };
}
