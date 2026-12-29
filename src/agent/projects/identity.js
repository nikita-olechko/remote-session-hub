import crypto from 'node:crypto';
import path from 'node:path';

export function projectId(dir) {
  const normalized = path.resolve(dir).replace(/\\/g, '/').toLowerCase();
  return crypto.createHash('sha1').update(normalized).digest('hex').slice(0, 12);
}

export function machineId(machineName) {
  return machineName.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 63) || 'machine';
}

/**
 * Machine name to put in session names: none on the machine hosting the hub (its agent reaches the
 * hub over loopback), unless `nameWithMachine` in the agent config says otherwise.
 */
export function sessionMachineTag({ machineName, hubUrl, nameWithMachine }) {
  if (typeof nameWithMachine === 'boolean') return nameWithMachine ? machineName : '';
  let host = '';
  try {
    host = new URL(hubUrl).hostname;
  } catch {}
  return ['127.0.0.1', 'localhost', '[::1]'].includes(host) ? '' : machineName;
}

/** "<folder> [- label] [- machine]"; label and machine are optional. */
export function sessionName(folderName, machineName, label = '') {
  const clean = (s) => (s || '').replace(/[^A-Za-z0-9 ._()@-]+/g, '').replace(/\s+/g, ' ').trim();
  return [folderName, label, machineName].map(clean).filter(Boolean).join(' - ');
}
