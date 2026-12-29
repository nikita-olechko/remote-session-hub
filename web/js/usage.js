import { formatWhen, relative } from './time.js';

const percent = (window) => `${Math.round(window.utilization)}%`;

/** When an ASAP prompt is expected to be sent, from the hub's usage report. */
export function asapEstimate(usage) {
  if (!usage?.known) return 'Sent right away; current usage could not be read';
  const { fiveHour, sevenDay } = usage;
  if (usage.available) {
    const used = fiveHour.active ? `${percent(fiveHour)} of the 5-hour window used` : 'no 5-hour window running';
    return `Sent right away · ${used}`;
  }
  const weekly = sevenDay.active && sevenDay.utilization >= 100 && sevenDay.resetsAt === usage.availableAt;
  return `Estimated ${formatWhen(usage.availableAt)} (${relative(usage.availableAt)}), when the ${weekly ? 'weekly' : '5-hour'} limit resets`;
}
