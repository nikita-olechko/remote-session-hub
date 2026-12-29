import { composeAutonomyInstructions } from './autonomy.js';
import { composeHandoffInstructions } from './handoff.js';
import { composeContextMaintenance } from './maintenance.js';
import { composeTaskInstructions } from './tasks.js';

export function composeSessionContext(project, { machineName, sessionName }) {
  const sections = [
    '# Project context (remote-session-hub)',
    `This session was started remotely as "${sessionName}" on ${machineName}, dedicated to the ` +
      `\`${project.name}\` repository at \`${project.path}\`` +
      (project.remote ? ` (origin: ${project.remote}).` : '.') +
      ' Treat the following as background knowledge about the project; verify details against the code before relying on them.',
  ];

  for (const global of project.globalContexts || []) {
    sections.push(`## ${global.title}`, global.body);
  }

  if (project.workspaceContext) {
    sections.push(`## Workspace: ${project.workspaceContext.title}`, project.workspaceContext.body);
  }

  if (project.repoContext) {
    sections.push(`## Repository: ${project.name}`, project.repoContext);
  } else if (project.readme) {
    sections.push(`## Repository: ${project.name} (README excerpt, no curated description)`, project.readme);
  } else {
    sections.push(`## Repository: ${project.name}`, 'No description is available; explore the repository to orient yourself.');
  }

  sections.push(composeTaskInstructions(), composeHandoffInstructions(), composeAutonomyInstructions(), composeContextMaintenance());

  return sections.join('\n\n') + '\n';
}
