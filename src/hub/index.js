import http from 'node:http';
import { paths } from '../shared/paths.js';
import { createAttachmentStore } from '../shared/attachments.js';
import { createLogger } from '../shared/log.js';
import { createLoginGuard } from './auth/login-guard.js';
import { DEMO_BLOCKED, isDemoHost, stripOwnerCookie } from './http/hosts.js';
import { HttpError, sendJson } from './http/respond.js';
import { serveStatic } from './http/static.js';
import { createRegistry } from './machines/registry.js';
import { guestRoutes } from './guest/routes.js';
import { guestHashes, hasGuestSession } from './guest/session.js';
import { hasValidSession } from './auth/session.js';
import { createHistoryStore } from './history/store.js';
import { agentRoutes } from './routes/agent.js';
import { todoRoutes } from './routes/todos.js';
import { createTodoStore } from './todos/store.js';
import { createTaskLinks } from './todos/links.js';
import { startTaskSweep } from './todos/sweep.js';
import { createApprovalStore } from './approvals/store.js';
import { approvalRoutes } from './routes/approvals.js';
import { createAuditLog } from './audit/log.js';
import { createAutonomy } from './autonomy/limits.js';
import { autonomyRoutes } from './routes/autonomy.js';
import { createInboxStore } from './inbox/store.js';
import { startInboxDeliverer } from './inbox/deliverer.js';
import { inboxRoutes } from './routes/inbox.js';
import { attachmentRoutes } from './routes/attachments.js';
import { historyRoutes } from './routes/history.js';
import { relayRoutes } from './routes/relay.js';
import { scheduleRoutes } from './routes/schedules.js';
import { scriptRoutes } from './routes/scripts.js';
import { userRoutes } from './routes/user.js';
import { startScheduleRunner } from './schedules/runner.js';
import { createScheduleStore } from './schedules/store.js';
import { createUsageMonitor } from './schedules/usage-monitor.js';

const log = createLogger('hub');
const GUEST_EXEMPT = /^\/api\/(login$|agent\/|relay\/)/;

export function startHub(config) {
  if (!config.passwordHash || !config.sessionSecret || !config.agentToken) {
    throw new Error('Hub is not initialised; run: npm run cli -- init-hub');
  }
  if (config.webMfa !== false && !config.totpSecret) {
    throw new Error('Web sign-in needs an authenticator code: run npm run cli -- init-mfa (or set hub.webMfa to false)');
  }
  if (!['127.0.0.1', '::1', 'localhost'].includes(config.host) && config.allowNetworkHost !== true) {
    throw new Error(`Hub host ${config.host} is reachable from the network; serve it through the tunnel on 127.0.0.1, or set hub.allowNetworkHost to true behind HTTPS`);
  }
  const registry = createRegistry();
  const store = createScheduleStore(paths.schedules);
  const history = createHistoryStore(paths.history);
  const todos = createTodoStore(paths.todos);
  const approvals = createApprovalStore(paths.approvals);
  const inbox = createInboxStore(paths.inbox);
  const audit = createAuditLog(paths.audit);
  const autonomy = createAutonomy(paths.autonomy);
  const links = createTaskLinks({ todos, inbox, registry, audit });
  startInboxDeliverer({ inbox, registry, todos, autonomy, audit });
  startTaskSweep({ todos, registry, inbox, links, autonomy, audit });
  const usage = createUsageMonitor();
  const attachments = createAttachmentStore(paths.attachments);
  attachments.prune();
  const runner = startScheduleRunner({ store, registry, usage, history, attachments });
  const requireSession = (req) => {
    if (!hasValidSession(req, config.sessionSecret)) throw new HttpError(401, 'Not signed in');
  };
  const routes = {
    ...userRoutes({ config, registry, limiter: createLoginGuard() }),
    ...agentRoutes({ config, registry, todos, store, runner, approvals, inbox, audit, autonomy, links }),
    ...todoRoutes({ todos, registry, requireSession, links, audit }),
    ...approvalRoutes({ approvals, todos, inbox, registry, audit, requireSession }),
    ...autonomyRoutes({ autonomy, audit, requireSession }),
    ...inboxRoutes({ inbox, requireSession }),
    ...scheduleRoutes({ store, registry, runner, usage, attachments, requireSession }),
    ...historyRoutes({ history, store, runner, attachments, requireSession }),
    ...attachmentRoutes({ attachments, requireSession }),
    ...relayRoutes({ config, registry }),
    ...scriptRoutes({ registry, store, requireSession }),
  };

  const handleGuest = guestRoutes({ registry, store, history });

  // With a demo host configured, guest sessions are honoured only there.
  const isGuest = (req) => guestHashes(config).length > 0 && !hasValidSession(req, config.sessionSecret)
    && (!config.demoHostname || isDemoHost(req, config)) && hasGuestSession(req, config.sessionSecret);

  const server = http.createServer(async (req, res) => {
    const pathname = new URL(req.url, 'http://x').pathname;
    const handler = routes[`${req.method} ${pathname}`];
    try {
      if (isDemoHost(req, config)) {
        stripOwnerCookie(req);
        if (DEMO_BLOCKED.test(pathname)) throw new HttpError(404, 'Not found');
      }
      if (pathname.startsWith('/api/') && !GUEST_EXEMPT.test(pathname) && isGuest(req)) {
        return await handleGuest(`${req.method} ${pathname}`, req, res);
      }
      if (handler) return await handler(req, res);
      if (pathname.startsWith('/api/')) throw new HttpError(404, 'Not found');
      if (req.method === 'GET' && serveStatic(paths.web, req, res)) return;
      throw new HttpError(404, 'Not found');
    } catch (error) {
      const status = error instanceof HttpError ? error.status : 500;
      if (status === 500) log.error(`${req.method} ${pathname}: ${error.stack || error}`);
      if (!res.headersSent) sendJson(res, status, { ok: false, message: status === 500 ? 'Internal error' : error.message });
    }
  });

  server.requestTimeout = 60_000;
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(config.port, config.host, () => {
      log.info(`listening on http://${config.host}:${config.port}`);
      resolve(server);
    });
  });
}
