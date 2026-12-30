/** Made-up tasks, approvals and activity for the demo, so guests see how sessions coordinate without real task text. */
export const COORDINATION_NOTICE = 'Sample tasks and approvals: the real ones stay private.';

const MINUTE = 60_000;
const ago = (now, minutes) => new Date(now - minutes * MINUTE).toISOString();

/** The first three machines, padded with stand-ins, so samples sit on machines the demo lists. */
function hosts(machines) {
  const stand = [{ id: 'sample-desktop', name: 'Desktop' }, { id: 'sample-laptop', name: 'Laptop' }, { id: 'sample-phone', name: 'Phone' }];
  return stand.map((s, i) => (machines[i] ? { id: machines[i].id, name: machines[i].name } : s));
}

const note = (now, minutes, text) => ({ at: ago(now, minutes), text });

function task(fields, now) {
  return {
    sampleWhere: fields.status && fields.status !== 'open' && fields.status !== 'waiting' && fields.status !== 'blocked' ? null : `Running in “${fields.sessionName}”`,
    status: 'open', sessionId: null, cwd: null, parentId: null, rootId: null, hops: 0, ref: null,
    waitingOn: null, blockedOn: null, autoResumes: 0, notes: [], doneAt: null,
    createdAt: ago(now, 90), updatedAt: ago(now, 5), ...fields,
  };
}

export function sampleTodos(machines, now = Date.now()) {
  const [desk, laptop, phone] = hosts(machines);
  const on = (m) => ({ machineId: m.id, machineName: m.name });
  return [
    task({ id: 's1a2b3c4', text: 'Nightly photo backup', projectName: 'home-server', sessionName: 'home-server', ...on(desk),
      status: 'waiting', waitingOn: 'the user: approval a-5f21c0',
      notes: [note(now, 80, 'Done: backup script written and tested on a copy. Next: create the scheduled job. Waiting on: approval a-5f21c0.')] }, now),
    task({ id: 's5d6e7f8', text: 'Website release notes', projectName: 'website', sessionName: 'website', ...on(desk),
      status: 'blocked', blockedOn: 's9a8b7c6', rootId: 's5d6e7f8',
      notes: [note(now, 60, 'Handed the changelog check to the laptop; resumes when it reports back.')] }, now),
    task({ id: 's9a8b7c6', text: 'Check changelog builds', projectName: 'website', sessionName: 'support - Website release notes - ' + laptop.name, ...on(laptop),
      parentId: 's5d6e7f8', rootId: 's5d6e7f8', hops: 1, ref: 'h-3c9e21aa',
      notes: [note(now, 40, 'Picked up h-3c9e21aa. Build passes on Node 22 and 24; checking links next.')] }, now),
    task({ id: 'sd4c3b2a', text: 'Sync phone photos', projectName: 'phone', sessionName: 'phone', ...on(phone),
      notes: [note(now, 30, 'Copied 212 of 380 files; continuing while on Wi-Fi.')] }, now),
    task({ id: 'se1f2a3b', text: 'Fix audio export preset', projectName: 'music', sessionName: 'music', ...on(laptop),
      status: 'done', doneAt: ago(now, 120), notes: [note(now, 120, 'Export preset now renders 48 kHz WAV; tested on two projects.')] }, now),
    task({ id: 'sf9e8d7c', text: 'Rotate test certificates', projectName: 'home-server', sessionName: 'home-server', ...on(desk),
      status: 'failed', doneAt: ago(now, 200), notes: [note(now, 200, 'Failed: the certificate tool needs a newer OpenSSL; logged for the next update.')] }, now),
  ];
}

export function sampleApprovals(machines, now = Date.now()) {
  const [desk, laptop] = hosts(machines);
  return [
    { id: 'a-5f21c0', status: 'pending', action: 'Create a nightly job at 02:00 that copies the photo library to the backup drive (keeps 30 copies).',
      project: 'home-server', machineId: desk.id, machineName: desk.name, sessionName: 'home-server', taskId: 's1a2b3c4',
      createdAt: ago(now, 75), decidedAt: null, expiresAt: null, usedAt: null },
    { id: 'a-91d4e7', status: 'granted', action: 'Force-push the cleaned history of the website draft branch.',
      project: 'website', machineId: laptop.id, machineName: laptop.name, sessionName: 'website', taskId: null,
      createdAt: ago(now, 50), decidedAt: ago(now, 45), expiresAt: ago(now, -1395), usedAt: null },
  ];
}

export const sampleAutonomy = { paused: false, pausedAt: null, lastRefusal: null, limits: { maxHops: 3, maxPerRoot: 5, maxPerHour: 20 } };

/** Sample activity, newest first, filtered like the real log by an id or word it contains. */
export function sampleAudit(match = null, now = Date.now()) {
  const entries = [
    { at: ago(now, 30), event: 'inbox-delivered', via: 'typed', sessionName: 'phone' },
    { at: ago(now, 40), event: 'task-picked', task: 's9a8b7c6', sessionName: 'support - Website release notes' },
    { at: ago(now, 45), event: 'approval-granted', approval: 'a-91d4e7', action: 'Force-push the cleaned history of the website draft branch.' },
    { at: ago(now, 45), event: 'approval-notice', approval: 'a-91d4e7', sessionName: 'website' },
    { at: ago(now, 59), event: 'receipt', ref: 'h-3c9e21aa', sessionName: 'support - Website release notes' },
    { at: ago(now, 60), event: 'handoff', ref: 'h-3c9e21aa', task: 's9a8b7c6', parent: 's5d6e7f8', project: 'website' },
    { at: ago(now, 60), event: 'task-status', task: 's5d6e7f8', status: 'blocked', blockedOn: 's9a8b7c6' },
    { at: ago(now, 75), event: 'approval-requested', approval: 'a-5f21c0', sessionName: 'home-server', task: 's1a2b3c4' },
    { at: ago(now, 120), event: 'task-status', task: 'se1f2a3b', status: 'done' },
  ];
  return match ? entries.filter((e) => JSON.stringify(e).includes(match)) : entries;
}
