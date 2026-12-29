#!/usr/bin/env node
// PreToolUse hook (Bash): refuses gated commands unless they cite an approval the user granted on
// the Tasks page. Patterns come from `gate.patterns` in config.json, else the defaults.
import { agentRequest } from '../hub/request.js';
import { loadConfig } from '../../shared/config.js';
import { DEFAULT_GATED, gateFor, refusal } from './gate-rules.js';
import { answer, readHookInput } from './input.js';

try {
  const input = await readHookInput();
  const patterns = loadConfig().gate?.patterns || DEFAULT_GATED;
  const gate = input.tool_name === 'Bash' ? gateFor(input.tool_input?.command, patterns) : null;
  if (gate) {
    const approval = gate.approvalId
      // Using (not just checking) spends the approval, so one grant lets one command through.
      ? await agentRequest('/api/agent/approvals/use', { id: gate.approvalId, sessionId: input.session_id || null }, { timeoutMs: 5_000 })
        .then((r) => ({ ...r.item, status: 'granted' }), (error) => ({ status: /not granted|already used|expired/.test(error.message) ? 'not usable by this session' : 'unreachable' }))
      : null;
    const reason = refusal(gate, approval);
    if (reason) answer({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason } });
  }
} catch {
  // A broken gate never blocks work
}
process.exit(0);
