import crypto from 'node:crypto';
import { loadConfig, saveConfig } from '../../shared/config.js';
import { safeEqual } from './password.js';
import { createCodeChecker } from './one-time-codes.js';
import { createRateLimiter } from './rate-limit.js';

export const hashMachineKey = (key) => crypto.createHash('sha256').update(String(key)).digest('hex');
export const newMachineKey = () => crypto.randomBytes(32).toString('base64url');

/**
 * Which machines may use the agent API. Without a TOTP secret every holder of the agent token is
 * approved. With one, a machine registers once with a current authenticator code and gets a
 * machine key it sends with every request.
 */
export function createMachineApproval(hubConfig, { persist = persistApprovals } = {}) {
  const limiter = createRateLimiter();
  const checkCode = createCodeChecker();

  const required = () => Boolean(hubConfig.totpSecret);

  function isApproved(id, key) {
    if (!required()) return true;
    const hash = hubConfig.machineKeys?.[id];
    return Boolean(hash && key) && (hubConfig.approvedMachines || []).includes(id) && safeEqual(hashMachineKey(key), hash);
  }

  return {
    required,
    isApproved,

    /** Returns { status: 'approved', key } (key is null when MFA is off), 'invalid' or 'blocked'. */
    register(id, code) {
      if (!required()) return { status: 'approved', key: null };
      if (limiter.isBlocked('register')) return { status: 'blocked' };
      if (!checkCode(hubConfig.totpSecret, code)) {
        limiter.recordFailure('register');
        return { status: 'invalid' };
      }
      const key = newMachineKey();
      hubConfig.approvedMachines = [...new Set([...(hubConfig.approvedMachines || []), id])];
      hubConfig.machineKeys = { ...hubConfig.machineKeys, [id]: hashMachineKey(key) };
      persist(hubConfig);
      return { status: 'approved', key };
    },
  };
}

function persistApprovals({ approvedMachines, machineKeys }) {
  const config = loadConfig();
  config.hub.approvedMachines = approvedMachines;
  config.hub.machineKeys = machineKeys;
  saveConfig(config);
}
