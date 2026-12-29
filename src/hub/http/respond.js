const MAX_BODY_BYTES = 256 * 1024;

export function sendJson(res, status, body, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers });
  res.end(JSON.stringify(body));
}

/** The raw request body, rejecting with 413 past `maxBytes`. */
export function readBody(req, maxBytes = MAX_BODY_BYTES) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new HttpError(413, 'Body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

export async function readJson(req) {
  if (!(req.headers['content-type'] || '').startsWith('application/json')) throw new HttpError(415, 'Expected application/json');
  const body = await readBody(req);
  try {
    return body.length ? JSON.parse(body.toString('utf8')) : {};
  } catch {
    throw new HttpError(400, 'Invalid JSON');
  }
}

const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

/** The visitor's address; Cloudflare's header is trusted only from a local tunnel. */
export function clientIp(req) {
  const remote = req.socket.remoteAddress || 'unknown';
  return (LOOPBACK.has(remote) && req.headers['cf-connecting-ip']) || remote;
}

/** The host name the request was made to, lower-cased and without a port. */
export const requestHost = (req) => String(req.headers.host || '').toLowerCase().replace(/:\d+$/, '');

export function isHttps(req) {
  return req.headers['x-forwarded-proto'] === 'https' || Boolean(req.headers['cf-visitor']?.includes('https'));
}

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
