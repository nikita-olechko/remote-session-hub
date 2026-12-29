import path from 'node:path';

const HOSTS = new Set(['claude.exe']);

/** Process tree lookups over the collector's `tree` list. */
export function createProcessTree(tree) {
  const byPid = new Map(tree.map((p) => [p.pid, p]));
  function ancestors(pid) {
    const chain = [];
    const seen = new Set();
    for (let p = byPid.get(byPid.get(pid)?.ppid); p && !seen.has(p.pid); p = byPid.get(p.ppid)) {
      seen.add(p.pid);
      chain.push(p);
    }
    return chain;
  }
  return {
    name: (pid) => byPid.get(pid)?.name?.replace(/\.exe$/i, '') || null,
    ancestors,
    /** Helpers a Claude session started (MCP servers, tool shells) belong to that session, not to the machine. */
    underClaude: (pid) => ancestors(pid).some((p) => HOSTS.has(p.name.toLowerCase())),
    under: (pid, root) => ancestors(pid).some((p) => p.pid === root),
  };
}

const quoteless = (s) => s.replace(/^"|"$/g, '');

/** Splits a Windows command line into arguments, keeping quoted parts together. */
export function splitCommand(command) {
  return (String(command || '').match(/"[^"]*"|\S+/g) || []).map(quoteless);
}

/** A short readable name for a script process, e.g. "live.run --strategy rsi2_letf" or "vite.js". */
export function processLabel(proc) {
  const args = splitCommand(proc.commandLine).slice(1);
  const module = args.indexOf('-m');
  if (module >= 0 && args[module + 1]) {
    const rest = args.slice(module + 2);
    const flag = rest.findIndex((a, i) => a.startsWith('--') && rest[i + 1] && !rest[i + 1].startsWith('-'));
    return flag >= 0 ? `${args[module + 1]} ${rest[flag]} ${rest[flag + 1]}` : args[module + 1];
  }
  const file = args.findIndex((a) => /\.(py|pyw|js|mjs|cjs|ts|ps1|vbs|bat|cmd)$/i.test(a));
  const exe = proc.name.replace(/\.exe$/i, '');
  if (file >= 0) {
    const name = path.win32.basename(args[file]);
    return /^np[mx]-cli\.js$/.test(name) ? `${name.slice(0, 3)} ${args.slice(file + 1).join(' ')}`.trim() : name;
  }
  return args.some((a) => /^-(command|c)$/i.test(a)) ? `${exe} command` : exe;
}

const normalize = (s) => String(s || '').replace(/["']/g, '').replace(/\s+/g, ' ').trim().toLowerCase();

/** Whether a running process is the program a task or shortcut starts. */
export function runsAction(proc, action) {
  if (!action?.execute) return false;
  const command = normalize(proc.commandLine);
  const exe = path.win32.basename(quoteless(action.execute)).toLowerCase();
  if (!command.includes(exe)) return false;
  return !action.arguments || command.includes(normalize(action.arguments));
}
