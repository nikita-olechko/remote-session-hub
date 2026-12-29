const HOUR_MS = 60 * 60 * 1000;

const pad = (n) => String(n).padStart(2, '0');

/** Value for an <input type="datetime-local"> in the browser's time zone. */
export function toLocalInput(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function addHours(date, hours) {
  return new Date(date.getTime() + hours * HOUR_MS);
}

export const addMinutes = (date, minutes) => addHours(date, minutes / 60);

function span(ms) {
  const minutes = Math.round(Math.abs(ms) / 60000);
  if (minutes < 1) return 'under a minute';
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return minutes % 60 ? `${hours} h ${minutes % 60} min` : `${hours} h`;
  return `${Math.round(hours / 24)} days`;
}

/** "in 2 h 15 min" or "5 min ago". */
export function relative(iso) {
  const ms = new Date(iso).getTime() - Date.now();
  if (!Number.isFinite(ms)) return '';
  return ms >= 0 ? `in ${span(ms)}` : `${span(ms)} ago`;
}

export function formatWhen(iso) {
  return new Date(iso).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}
