import fs from 'node:fs';
import { loadConfig, saveConfig } from '../../shared/config.js';
import { machineId } from '../../agent/projects/identity.js';
import { registerWithHub } from '../../agent/register.js';
import { describeRoot, parseFolderSpec, parseRootSpec, serializeRoot } from '../../agent/projects/roots.js';
import { asList } from '../args.js';

export default async function initAgent({ flags }) {
  const config = loadConfig();
  const previousName = config.agent.machineName;
  const roots = [...asList(flags.root).map(parseRootSpec), ...asList(flags.folder).map(parseFolderSpec)];
  for (const root of roots) {
    if (!fs.existsSync(root.path)) throw new Error(`Root does not exist: ${root.path}`);
  }
  const token = flags.token || config.agent.token || config.hub.agentToken;
  if (!token) throw new Error('Pass --token <agent token> (printed by init-hub on the hub machine)');

  config.agent = {
    ...config.agent,
    enabled: true,
    hubUrl: flags['hub-url'] || config.agent.hubUrl,
    token,
    machineName: flags['machine-name'] || config.agent.machineName,
    permissionMode: flags['permission-mode'] || config.agent.permissionMode,
    chrome: flags.chrome === undefined ? config.agent.chrome : flags.chrome !== 'off',
    roots: roots.length ? roots.map(serializeRoot) : config.agent.roots,
  };
  if (machineId(config.agent.machineName) !== machineId(previousName)) config.agent.machineKey = null;
  await approveMachine(config.agent, flags.totp);
  saveConfig(config);
  console.log(`Agent "${config.agent.machineName}" -> ${config.agent.hubUrl} (permission mode: ${config.agent.permissionMode}, Chrome: ${config.agent.chrome ? 'on' : 'off'})`);
  if (config.agent.permissionMode === 'bypassPermissions') {
    console.log('Warning: sessions on this machine will run tools without asking. Anyone who can sign in to the hub can then run commands here.');
  }
  console.log(`Project roots:\n  ${config.agent.roots.map(describeRoot).join('\n  ') || '(none; pass --root <dir> or --folder <dir>)'}`);
}

/** Registers with the hub; keeps an existing machine key unless a new code is given. */
async function approveMachine(agent, totp) {
  if (totp === true) throw new Error('Pass the current authenticator code: --totp <code>');
  if (agent.machineKey && !totp) return;
  let key;
  try {
    key = await registerWithHub(agent, totp);
  } catch (error) {
    const unreachable = error.name === 'TimeoutError' || error.message === 'fetch failed';
    if (!unreachable) throw new Error(`Hub rejected this machine: ${error.message}`);
    if (totp) throw new Error(`Could not reach the hub at ${agent.hubUrl} to register: ${error.message}`);
    console.warn(`Could not reach the hub at ${agent.hubUrl}; if it requires MFA, run init-agent again with --totp <code>.`);
    return;
  }
  if (key) {
    agent.machineKey = key;
    console.log('Machine approved by the hub.');
  }
}
