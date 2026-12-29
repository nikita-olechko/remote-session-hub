import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { createAuditLog } from '../../src/hub/audit/log.js';
import { createAutonomy } from '../../src/hub/autonomy/limits.js';
import { createApprovalStore } from '../../src/hub/approvals/store.js';
import { createInboxStore } from '../../src/hub/inbox/store.js';
import { createTaskLinks } from '../../src/hub/todos/links.js';
import { createTodoStore } from '../../src/hub/todos/store.js';

/** A temporary file path under a fresh folder. */
export const tempFile = (name) => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'cc-hub-')), name);

/** A registry double: machines with sessions, recording every dispatched command. */
export function fakeRegistry(machines, respond = () => ({ ok: true, message: 'ok', sessionName: 'target' })) {
  const sent = [];
  return {
    sent,
    machines,
    list: () => machines,
    dispatch: async (machineId, command) => {
      sent.push({ machineId, command });
      return respond(machineId, command);
    },
  };
}

/** Every hub store the autonomy features use, on temporary files. */
export function hubStores(registry, limits) {
  const todos = createTodoStore(tempFile('todos.json'));
  const inbox = createInboxStore(tempFile('inbox.json'));
  const audit = createAuditLog(tempFile('audit.jsonl'));
  const autonomy = createAutonomy(tempFile('autonomy.json'), limits);
  const approvals = createApprovalStore(tempFile('approvals.json'));
  const links = createTaskLinks({ todos, inbox, registry, audit });
  return { todos, inbox, audit, autonomy, approvals, links };
}

/** Calls a route handler with a JSON body and returns the response it wrote. */
export function call(routes, route, body = {}, headers = {}) {
  const req = Readable.from([Buffer.from(JSON.stringify(body))]);
  req.headers = { 'content-type': 'application/json', 'x-machine-id': 'desk', ...headers };
  req.url = route.split(' ')[1];
  const res = { status: 0, body: null, writeHead(status) { this.status = status; }, end(data) { this.body = JSON.parse(data); } };
  return Promise.resolve(routes[route](req, res)).then(() => res);
}
