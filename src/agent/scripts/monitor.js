import dns from 'node:dns/promises';
import path from 'node:path';
import { paths, repoRoot } from '../../shared/paths.js';
import { createLogger } from '../../shared/log.js';
import { buildScripts } from './build.js';
import { collectRaw } from './collect.js';
import { cleanupEntry, schedulerEntry } from './connector.js';
import { loadScriptNotes } from './notes.js';
import { createOwnerResolver } from './owner.js';

const log = createLogger('scripts');
const REFRESH_MS = 60_000;
const LOOKUP_MS = 1500;
const PRIVATE = /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|::1$|fe80:)/i;

/** Reverse DNS for public addresses, cached; private ones (LAN, Tailscale) stay as numbers. */
function createHostNames() {
  const names = new Map();
  return {
    async resolve(ips) {
      await Promise.all([...new Set(ips)].filter((ip) => !names.has(ip) && !PRIVATE.test(ip)).map(async (ip) => {
        names.set(ip, ip);
        const found = await Promise.race([dns.reverse(ip).catch(() => []), new Promise((r) => setTimeout(() => r([]), LOOKUP_MS))]);
        if (found[0]) names.set(ip, found[0]);
      }));
    },
    name: (ip) => names.get(ip) || ip,
  };
}

/**
 * Keeps an up-to-date list of the scripts on this machine, refreshed every minute in the
 * background. `version` changes with every new list so the agent sends it only when it changed.
 */
export function createScriptMonitor({ roots, catalog }) {
  const ownerOf = createOwnerResolver(catalog);
  const hosts = createHostNames();
  const rootPaths = roots.map((r) => r.path);
  let snapshot = { version: 0, scripts: [], collectedAt: null, error: null };
  let busy = false;

  async function refresh() {
    if (busy) return;
    busy = true;
    try {
      const raw = await collectRaw(rootPaths);
      await hosts.resolve(raw.tcp.filter((c) => c.state === 'Established').map((c) => c.remoteAddress));
      const scripts = buildScripts(raw, {
        roots: rootPaths,
        ownerOf,
        noteFor: loadScriptNotes(path.join(repoRoot, 'script-notes')),
        hostName: hosts.name,
        selfPid: process.pid,
        runSession: paths.runSession,
      });
      const owner = ownerOf([repoRoot]);
      const connector = [schedulerEntry(owner), cleanupEntry(owner)].filter(Boolean);
      snapshot = { version: snapshot.version + 1, scripts: [...connector, ...scripts], collectedAt: new Date().toISOString(), error: null };
    } catch (error) {
      log.warn(error.message);
      snapshot = { ...snapshot, version: snapshot.version + 1, error: error.message };
    } finally {
      busy = false;
    }
  }

  return {
    start() {
      refresh();
      setInterval(refresh, REFRESH_MS).unref();
    },
    snapshot: () => snapshot,
  };
}
