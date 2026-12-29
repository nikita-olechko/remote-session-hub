import { verifyPassword } from '../auth/password.js';
import { clearSessionCookie, hasValidSession, issueSessionCookie } from '../auth/session.js';
import { demoPassword, isGuestPassword, issueGuestCookie } from '../guest/session.js';
import { createCodeChecker } from '../auth/one-time-codes.js';
import { HttpError, clientIp, readJson, sendJson } from '../http/respond.js';
import { isDemoHost } from '../http/hosts.js';

export function userRoutes({ config, registry, limiter }) {
  const demo = demoPassword(config);
  const checkCode = createCodeChecker();
  const ownerNeedsCode = () => config.webMfa === true && Boolean(config.totpSecret);
  const demoUrl = (password = '') => `https://${config.demoHostname}/${password ? `#password=${encodeURIComponent(password)}` : ''}`;

  const requireSession = (req) => {
    if (!hasValidSession(req, config.sessionSecret)) throw new HttpError(401, 'Not signed in');
  };

  const onlineMachine = (machineId) => {
    const machine = registry.list().find((m) => m.id === machineId);
    if (!machine) throw new HttpError(404, 'Unknown machine');
    if (!machine.online) throw new HttpError(409, `${machine.name} is offline`);
    return machine;
  };

  const folderTarget = (machine, { rootId, path }) => {
    if (!machine.roots.some((r) => r.id === rootId)) throw new HttpError(404, 'Unknown project root');
    if (!Array.isArray(path) || path.length > 12 || !path.every((s) => typeof s === 'string' && s.length > 0 && s.length <= 100)) {
      throw new HttpError(400, 'Invalid folder path');
    }
    return { rootId, path };
  };

  const repoOption = (repo) => {
    if (!repo) return null;
    if (typeof repo.name !== 'string' || !repo.name) throw new HttpError(400, 'Repository name is required');
    return { name: repo.name.slice(0, 100), visibility: repo.visibility === 'public' ? 'public' : 'private' };
  };

  const sessionLabel = (label) => (typeof label === 'string' ? label.trim().slice(0, 60) : '');

  return {
    'GET /api/session': (req, res) => {
      const authenticated = hasValidSession(req, config.sessionSecret);
      if (authenticated) return sendJson(res, 200, { authenticated });
      const onDemo = isDemoHost(req, config);
      sendJson(res, 200, {
        authenticated,
        mfa: !onDemo && ownerNeedsCode(),
        demoPassword: !config.demoHostname || onDemo ? demo : null,
        demoUrl: config.demoHostname && !onDemo && demo ? demoUrl() : null,
      });
    },

    'POST /api/login': async (req, res) => {
      const ip = clientIp(req);
      if (limiter.isBlocked(ip)) throw new HttpError(429, 'Too many attempts, try again later');
      const { password, code } = await readJson(req);
      const onDemo = isDemoHost(req, config);
      // Guest sign-ins never reset the count, so they can't lift the limit on guessing the owner's password.
      if (isGuestPassword(password, config)) {
        if (config.demoHostname && !onDemo) return sendJson(res, 200, { ok: true, guest: true, redirect: demoUrl(password) });
        return sendJson(res, 200, { ok: true, guest: true }, { 'Set-Cookie': issueGuestCookie(req, config.sessionSecret) });
      }
      const owner = !onDemo && verifyPassword(password, config.passwordHash) && (!ownerNeedsCode() || checkCode(config.totpSecret, code));
      if (!owner) {
        limiter.recordFailure(ip);
        throw new HttpError(401, onDemo ? 'Wrong password' : ownerNeedsCode() ? 'Wrong password or authenticator code' : 'Wrong password');
      }
      limiter.reset(ip);
      sendJson(res, 200, { ok: true }, { 'Set-Cookie': issueSessionCookie(req, config.sessionSecret) });
    },

    'POST /api/logout': (req, res) => {
      sendJson(res, 200, { ok: true }, { 'Set-Cookie': clearSessionCookie() });
    },

    'GET /api/machines': (req, res) => {
      requireSession(req);
      sendJson(res, 200, { machines: registry.list() });
    },

    'POST /api/launch': async (req, res) => {
      requireSession(req);
      const { machineId, projectId, replace, label } = await readJson(req);
      const machine = onlineMachine(machineId);
      if (!machine.projects.some((p) => p.id === projectId)) throw new HttpError(404, 'Unknown project');
      const result = await registry.dispatch(machineId, { type: 'launch', projectId, replace: replace === true, label: sessionLabel(label) });
      sendJson(res, result.ok ? 200 : result.existing ? 409 : 502, result);
    },

    'POST /api/folders': async (req, res) => {
      requireSession(req);
      const body = await readJson(req);
      const machine = onlineMachine(body.machineId);
      const result = await registry.dispatch(machine.id, { type: 'list-folders', ...folderTarget(machine, body) });
      sendJson(res, result.ok ? 200 : 502, result);
    },

    'POST /api/projects/new': async (req, res) => {
      requireSession(req);
      const body = await readJson(req);
      const machine = onlineMachine(body.machineId);
      if (!body.path?.length) throw new HttpError(400, 'Pick or create a folder inside the root');
      const command = { type: 'new-project', ...folderTarget(machine, body), repo: repoOption(body.repo), label: sessionLabel(body.label) };
      const result = await registry.dispatch(machine.id, command);
      sendJson(res, result.ok ? 200 : result.existing ? 409 : 502, result);
    },
  };
}
