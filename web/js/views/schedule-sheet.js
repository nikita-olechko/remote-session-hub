import { api } from '../api.js';
import { el, toast } from '../dom.js';
import { addHours, addMinutes, formatWhen, relative, toLocalInput } from '../time.js';
import { sessionWindows } from '../sessions.js';
import { asapEstimate } from '../usage.js';
import { attachmentPicker } from './attachment-picker.js';
import { folderOptions } from './folder-options.js';
import { sessionWheel } from './session-wheel.js';
import { openSheet } from './sheet.js';

export const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'];
const QUICK_HOURS = [1, 2, 3];
const NUDGE_MINUTES = 5;

function segmented(options, selected, onChange) {
  const buttons = options.map(([value, label]) => el('button', {
    type: 'button',
    class: 'segment',
    'aria-pressed': String(value === selected),
    onClick: () => {
      buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(options[i][0] === value)));
      onChange(value);
    },
  }, label));
  return el('div', { class: 'segmented', role: 'group' }, buttons);
}

/**
 * Form to schedule a prompt that starts a session in a project, or a message typed into a running
 * session (`messageTo`, or a task of kind `message`). `task` is edited in place; `draft`
 * pre-fills a new task, e.g. when scheduling a finished one again; `sessions` are the project's
 * active sessions.
 */
export function openScheduleSheet({
  machineId, machineName, projectId, projectName, task = null, draft = null, sessions = [], messageTo = null, heading = null, onSaved,
}) {
  const source = task || draft || {};
  const target = source.kind === 'message' ? { id: source.sessionId, name: source.sessionName } : messageTo;
  const isMessage = Boolean(target);
  const noun = isMessage ? 'message' : 'prompt';
  const state = {
    runAt: task && !task.asap ? new Date(task.runAt) : addHours(new Date(), 1),
    asap: Boolean(source.asap),
    effort: source.effort || null,
    closeExisting: source.closeExisting ?? sessions.length > 0,
    carryContext: Boolean(source.carryContext),
    usage: null,
  };

  const when = el('input', { class: 'field', type: 'datetime-local', required: true, value: toLocalInput(state.runAt) });
  const whenHint = el('div', { class: 'hint' });
  const prompt = el('textarea', {
    class: 'field prompt',
    rows: 7,
    placeholder: isMessage ? 'What should be sent to the session?' : 'What should Claude do when the session starts?',
    required: true,
  });
  prompt.value = source.prompt || '';
  const images = attachmentPicker(source.attachments || []);
  const error = el('div', { class: 'error' });

  const setRunAt = (date) => {
    state.runAt = date;
    state.asap = false;
    when.value = toLocalInput(date);
    renderHint();
  };
  const wheelSlot = el('div', { class: 'hint' }, 'Loading session windows…');
  let wheel = null;
  const renderHint = () => {
    wheel?.update(state.asap ? null : state.runAt);
    when.disabled = state.asap;
    asap.setAttribute('aria-pressed', String(state.asap));
    if (state.asap) whenHint.textContent = state.usage ? asapEstimate(state.usage) : 'Checking usage…';
    else whenHint.textContent = Number.isNaN(state.runAt.getTime()) ? '' : `${formatWhen(state.runAt.toISOString())} · ${relative(state.runAt.toISOString())}`;
  };
  when.addEventListener('input', () => {
    state.runAt = new Date(when.value);
    renderHint();
  });

  const asap = el('button', {
    type: 'button',
    class: 'chip toggle',
    title: 'Send as soon as usage is available',
    onClick: () => {
      state.asap = !state.asap;
      renderHint();
    },
  }, 'ASAP');
  const base = () => (state.runAt > new Date() ? state.runAt : new Date());
  const quick = el('div', { class: 'chips' },
    asap,
    el('button', { type: 'button', class: 'chip', onClick: () => setRunAt(new Date()) }, 'Now'),
    el('button', { type: 'button', class: 'chip', onClick: () => setRunAt(new Date(Math.max(addMinutes(state.runAt, -NUDGE_MINUTES), Date.now()))) }, `−${NUDGE_MINUTES} min`),
    el('button', { type: 'button', class: 'chip', onClick: () => setRunAt(addMinutes(base(), NUDGE_MINUTES)) }, `+${NUDGE_MINUTES} min`),
    QUICK_HOURS.map((h) => el('button', { type: 'button', class: 'chip', onClick: () => setRunAt(addHours(base(), h)) }, `+${h} h`)));
  renderHint();
  api.usage().catch(() => ({ known: false })).then((usage) => {
    state.usage = usage;
    if (usage.known) {
      wheel = sessionWheel(sessionWindows(usage), setRunAt);
      wheelSlot.replaceWith(wheel.node);
    } else {
      wheelSlot.textContent = 'Session windows are unavailable because usage could not be read.';
    }
    renderHint();
  });

  const label = el('input', { class: 'field', placeholder: 'Session name (optional)', maxlength: 60, spellcheck: false, value: source.label || '' });
  const effort = segmented([[null, 'Default'], ...EFFORTS.map((e) => [e, e])], state.effort, (value) => { state.effort = value; });

  const save = el('button', { class: 'primary', type: 'submit' }, task ? 'Save changes' : 'Schedule prompt');
  const remove = task && el('button', {
    type: 'button',
    class: 'danger-button',
    onClick: async () => {
      if (!confirm(`Delete this scheduled ${noun}?`)) return;
      await api.deleteSchedule(task.id).then(() => { close(); onSaved?.(); }, (e) => { error.textContent = e.message; });
    },
  }, 'Delete');
  const cancel = el('button', { type: 'button', class: 'link-button', onClick: () => close() }, 'Cancel');

  const folderSection = [el('label', { class: 'label' }, 'If the folder is in use'), folderOptions(sessions, state)];
  const form = el('form', {
    class: 'schedule-form',
    onSubmit: async (event) => {
      event.preventDefault();
      if (!state.asap && Number.isNaN(state.runAt.getTime())) {
        error.textContent = 'Pick a valid time';
        return;
      }
      if (images.busy()) {
        error.textContent = 'Wait for the images to finish uploading';
        return;
      }
      save.disabled = true;
      error.textContent = '';
      const fields = {
        kind: isMessage ? 'message' : 'session',
        sessionId: target?.id,
        runAt: state.asap ? null : state.runAt.toISOString(),
        asap: state.asap,
        effort: state.effort,
        prompt: prompt.value,
        closeExisting: state.closeExisting,
        carryContext: state.carryContext,
        label: isMessage ? null : label.value,
        attachments: images.ids(),
      };
      try {
        const saved = task ? await api.updateSchedule({ id: task.id, ...fields }) : await api.createSchedule({ machineId, projectId, ...fields });
        close();
        toast(state.asap ? 'Queued to send as soon as usage allows' : `Scheduled for ${formatWhen(saved.task.runAt)}`);
        onSaved?.();
      } catch (e) {
        error.textContent = e.message;
        save.disabled = false;
      }
    },
  },
  !isMessage && sessions.length ? folderSection : null,
  el('label', { class: 'label' }, 'Send at'), when, quick, whenHint,
  el('label', { class: 'label' }, 'Or at the start of a session'), wheelSlot,
  !isMessage && [el('label', { class: 'label' }, 'Effort'), effort],
  !isMessage && [el('label', { class: 'label' }, 'Session name'), label],
  el('label', { class: 'label' }, isMessage ? 'Message' : 'Prompt'), prompt, images.node,
  !isMessage && !sessions.length ? folderSection : null,
  error,
  el('div', { class: 'actions' }, save, remove, cancel));

  const description = isMessage
    ? 'At the chosen time (or, with ASAP, once usage is available) the connector types the message into this session\'s terminal ' +
      'and presses Enter, as if you typed it. The session keeps running; nothing restarts. If it is waiting on a question or ' +
      'permission prompt then, the message waits until that is answered.'
    : 'At the chosen time (or, with ASAP, once usage is available) the connector opens a Remote Control session in this project ' +
      'and sends the prompt. If the machine is offline then, it is sent once the machine is back.';
  const close = openSheet(projectName,
    el('h2', {}, `${task ? 'Edit scheduled' : 'Schedule a'} ${noun}`),
    el('div', { class: 'path' }, [isMessage && target.name, projectName, machineName].filter(Boolean).join(' · ')),
    heading,
    el('p', { class: 'summary hint' }, description),
    form);
  images.listen(form);
  prompt.focus();
}
