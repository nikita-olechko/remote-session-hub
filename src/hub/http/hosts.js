import { requestHost } from './respond.js';

/** True for requests made to the view-only demo host name, when one is configured. */
export const isDemoHost = (req, config) => Boolean(config.demoHostname) && requestHost(req) === config.demoHostname.toLowerCase();

/** Routes the demo host never serves: owner-only APIs reached with machine or relay tokens. */
export const DEMO_BLOCKED = /^\/api\/(agent|relay)\//;

/** Drops the owner session cookie from a demo-host request, so only guest sessions count there. */
export function stripOwnerCookie(req) {
  if (!req.headers.cookie) return;
  req.headers.cookie = req.headers.cookie.split(';').map((c) => c.trim()).filter((c) => !c.startsWith('cc_session=')).join('; ');
}
