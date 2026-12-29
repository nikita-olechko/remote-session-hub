import { el } from '../dom.js';
import { relative } from '../time.js';

const timeLabel = (iso) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const level = (percent) => (percent >= 90 ? 'high' : percent >= 70 ? 'mid' : 'low');

/** Top-bar summary of the current five-hour session's usage, with the weekly window in its tooltip. */
export function renderUsageBadge(node, usage) {
  node.hidden = !usage?.known;
  if (!usage?.known) return;
  const { fiveHour, sevenDay } = usage;
  const percent = Math.round(fiveHour.utilization);
  const resets = fiveHour.active ? `resets ${timeLabel(fiveHour.resetsAt)}` : 'no session running';
  const weekly = `Weekly: ${Math.round(sevenDay.utilization)}% used${sevenDay.active ? `, resets ${relative(sevenDay.resetsAt)}` : ''}`;

  node.title = `Session: ${percent}% used, ${fiveHour.active ? `resets ${relative(fiveHour.resetsAt)}` : 'no window running'}\n${weekly}`;
  node.replaceChildren(
    el('span', { class: 'usage-label' }, 'Session'),
    el('span', { class: 'usage-bar', 'aria-hidden': 'true' },
      el('span', { class: `usage-fill ${level(percent)}`, style: `width: ${Math.min(100, percent)}%` })),
    el('strong', {}, `${percent}%`),
    el('span', { class: 'usage-resets' }, resets));
}
