/** Commands that need a granted approval, as regular expressions over the Bash command text. */
export const DEFAULT_GATED = [
  'git\\s+push\\s+.*(--force\\b|-f\\b|--force-with-lease\\b)',
  'git\\s+reset\\s+--hard\\s+origin',
  'midclt\\s+call\\s+(-j\\s+)?[\\w.]*\\.(create|update|delete|do_delete|redeploy|upgrade|stop|start|restart)\\b',
  'gh\\s+repo\\s+(delete|edit\\s+.*--visibility)',
  'gh\\s+ssh-key\\s+add',
];

const APPROVAL_ID = /\ba-[0-9a-f]{6}\b/;

/** Which gated pattern a command matches, or null; and the approval id it cites, if any. */
export function gateFor(command, patterns = DEFAULT_GATED) {
  const text = String(command || '');
  const matched = patterns.find((p) => {
    try {
      return new RegExp(p, 'i').test(text);
    } catch {
      return false;
    }
  });
  return matched ? { pattern: matched, approvalId: APPROVAL_ID.exec(text)?.[0] || null } : null;
}

/** Why a gated command is refused, or null when its approval is granted. */
export function refusal(gate, approval) {
  if (!gate) return null;
  const how = 'Request one with `approval request "<exact command and what it affects>"`, wait for the user to grant it on the Tasks page, then rerun the command with `# <approval id>` at its end.';
  if (!gate.approvalId) return `This command needs the user's approval (it matches ${gate.pattern}). ${how}`;
  if (!approval || approval.status === 'unreachable') return `Approval ${gate.approvalId} could not be checked with the hub. ${how}`;
  if (approval.status !== 'granted') return `Approval ${gate.approvalId} is ${approval.status}, not granted. ${how}`;
  return null;
}
