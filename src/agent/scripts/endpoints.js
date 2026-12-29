const LOOPBACK = new Set(['127.0.0.1', '::1']);
const ANY = new Set(['0.0.0.0', '::']);

/**
 * Network endpoints of a group of processes in words: ports they listen on, local apps they
 * connect to (named by the process listening there), and remote hosts.
 */
export function describeEndpoints(pids, tcp, { processName, hostName = (ip) => ip }) {
  const own = new Set(pids);
  const ownPorts = new Set(tcp.filter((c) => own.has(c.pid)).map((c) => c.localPort));
  const listeners = new Map(tcp.filter((c) => c.state === 'Listen').map((c) => [c.localPort, c.pid]));
  const listen = new Set();
  const local = new Set();
  const remote = new Set();
  for (const c of tcp) {
    if (!own.has(c.pid)) continue;
    if (c.state === 'Listen') {
      listen.add(`listens on ${ANY.has(c.localAddress) ? 'all interfaces' : c.localAddress === '127.0.0.1' ? 'localhost' : c.localAddress}:${c.localPort}`);
    } else if (LOOPBACK.has(c.remoteAddress)) {
      const target = listeners.get(c.remotePort);
      if (target !== undefined && !own.has(target) && !ownPorts.has(c.remotePort)) local.add(`connects to ${processName(target) || 'localhost'}:${c.remotePort}`);
    } else if (!own.has(listeners.get(c.localPort))) {
      remote.add(`connects to ${hostName(c.remoteAddress)}:${c.remotePort}`);
    }
  }
  return [...listen, ...local, ...remote].slice(0, 12);
}
