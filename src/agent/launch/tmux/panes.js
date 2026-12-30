import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

const run = (args, options = {}) => execFileSync('tmux', args, { encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore'], timeout: 5_000, ...options });

/** Parent pid of `pid` from /proc, or null where /proc is unavailable. */
function parentOf(pid) {
  try {
    const stat = fs.readFileSync(`/proc/${pid}/stat`, 'utf8');
    return Number(stat.slice(stat.lastIndexOf(')') + 2).split(' ')[1]) || null;
  } catch {
    return null;
  }
}

/** Pids of every pane in the running tmux server, keyed to pane ids; empty without tmux. */
function panePids() {
  try {
    return new Map(run(['list-panes', '-a', '-F', '#{pane_pid} #{pane_id}']).trim().split('\n').filter(Boolean)
      .map((line) => line.split(' ')).map(([pid, pane]) => [Number(pid), pane]));
  } catch {
    return new Map();
  }
}

/** The tmux pane `pid` runs in (the pane's process or one of its descendants), or null. */
export function paneFor(pid, panes = panePids(), parent = parentOf) {
  for (let current = pid, hops = 0; current && current > 1 && hops < 32; current = parent(current), hops += 1) {
    if (panes.has(current)) return panes.get(current);
  }
  return null;
}

/** Pastes `text` into `pane` as one bracketed paste, then presses Enter. */
export function pasteIntoPane(pane, text) {
  const buffer = `session-hub-${process.pid}`;
  run(['load-buffer', '-b', buffer, '-'], { input: text });
  run(['paste-buffer', '-b', buffer, '-d', '-p', '-t', pane]);
  run(['send-keys', '-t', pane, 'Enter']);
}
