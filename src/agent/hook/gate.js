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
      ? await agentRequest('/api/agent/approvals/check', { id: gate.approvalId }, { timeoutMs: 5_000 }).then((r) => r.item, () => null)
      : null;
    const reason = refusal(gate, approval);
    if (reason) answer({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason } });
  }
} catch {
  // A broken gate never blocks work
}
process.exit(0);
