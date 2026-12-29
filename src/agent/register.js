import { machineId } from './projects/identity.js';

/**
 * Registers this machine with the hub, sending an authenticator code when given. Resolves to the
 * machine key the hub issued, or null when the hub does not require MFA.
 */
export async function registerWithHub({ hubUrl, token, machineName }, totp) {
  const base = hubUrl.replace(/\/+$/, '');
  const res = await fetch(`${base}/api/agent/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ id: machineId(machineName), ...(totp && { totp: String(totp) }) }),
    signal: AbortSignal.timeout(15_000),
  });
  const body = await res.json().catch(() => ({}));
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(body.message || body.error || `Hub responded ${res.status}`);
  return body.machineKey || null;
}
