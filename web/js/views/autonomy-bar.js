import { api } from '../api.js';
import { el, toast } from '../dom.js';
import { relative } from '../time.js';

/** The kill switch for hand-offs and automatic wake-ups, with the caps and the last refusal. */
export function renderAutonomyBar(state, heldCount, onChange) {
  if (!state) return null;
  const toggle = async (event) => {
    event.currentTarget.disabled = true;
    try {
      await api.setAutonomy(!state.paused);
      toast(state.paused ? 'Hand-offs and wake-ups resumed' : 'Hand-offs and wake-ups paused');
      onChange();
    } catch (error) {
      toast(error.message);
    }
  };
  const { maxHops, maxPerRoot, maxPerHour } = state.limits || {};
  return el('div', { class: `card autonomy${state.paused ? ' paused' : ''}` },
    el('div', { class: 'card-head' },
      el('div', {},
        el('div', { class: 'card-title' }, state.paused ? `Hand-offs paused ${relative(state.pausedAt)}` : 'Sessions hand off and wake each other'),
        el('div', { class: 'card-sub' }, [
          maxHops && `limits: ${maxHops} hops, ${maxPerRoot} per task, ${maxPerHour} an hour`,
          heldCount ? `${heldCount} message${heldCount > 1 ? 's' : ''} held for delivery` : null,
        ].filter(Boolean).join(' · ')),
        state.lastRefusal && el('div', { class: 'card-sub' }, `Last refused ${relative(state.lastRefusal.at)}: ${state.lastRefusal.reason}`)),
      el('button', { class: state.paused ? 'primary small-primary' : 'danger-button small-danger', onClick: toggle }, state.paused ? 'Resume' : 'Pause all')));
}
