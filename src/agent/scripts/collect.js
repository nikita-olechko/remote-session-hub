import { execFile } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const COLLECT_SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'windows', 'collect.ps1');
const TIMEOUT_MS = 60_000;
const EMPTY = { tasks: [], startup: [], processes: [], tree: [], tcp: [] };

const list = (value) => (Array.isArray(value) ? value : value ? [value] : []);

/** This machine's tasks, startup items, script processes and TCP endpoints; empty off Windows. */
export function collectRaw(roots) {
  if (process.platform !== 'win32') return Promise.resolve(EMPTY);
  return new Promise((resolve, reject) => {
    execFile('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', COLLECT_SCRIPT, '-Roots', roots.join('|')],
      { windowsHide: true, timeout: TIMEOUT_MS, maxBuffer: 16 * 1024 * 1024, encoding: 'utf8' },
      (error, stdout) => {
        if (error) return reject(new Error(`collecting scripts failed: ${error.message}`));
        try {
          const raw = JSON.parse(stdout.replace(/^﻿/, ''));
          resolve(Object.fromEntries(Object.keys(EMPTY).map((k) => [k, list(raw[k])])));
        } catch (e) {
          reject(new Error(`collecting scripts returned unreadable output: ${e.message}`));
        }
      });
  });
}
