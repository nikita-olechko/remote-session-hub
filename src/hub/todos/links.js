import { findSession, notifySession } from '../inbox/notify.js';

const resumeMessage = (task, waiter, outcome, summary) => [
  `[Task ${task.id} "${task.text}"${task.projectName ? ` in ${task.projectName}` : ''} ${outcome}${summary ? `: ${summary}` : ''}]`,
  `Your task ${waiter.id} "${waiter.text}" was blocked on it and is open again. Run \`task show ${waiter.id}\` for its notes and carry on from where it stopped.`,
].join('\n');

/**
 * What follows when a task changes hands or closes: tasks blocked on it reopen and their sessions
 * are told to resume, and a session whose task was picked up by another is told so.
 */
export function createTaskLinks({ todos, inbox, registry, audit }) {
  const ctx = { inbox, registry, audit };

  return {
    /** Reopens and wakes every task blocked on `task`, now done or failed. */
    closed(task, summary) {
      const outcome = task.status === 'failed' ? 'failed' : 'is done';
      const woken = [];
      for (const waiter of todos.waitersOf(task.id)) {
        todos.setStatus(waiter.id, 'open', `Task ${task.id} ${outcome}${summary ? `: ${summary}` : ''}`);
        notifySession(ctx, {
          sessionId: waiter.sessionId, sessionName: waiter.sessionName, machineId: waiter.machineId, projectId: waiter.projectId,
          message: resumeMessage(task, waiter, outcome, summary), resumeTask: waiter.id, event: 'task-resume',
        });
        woken.push(waiter.id);
      }
      return woken;
    },

    /** Tells the previous owner of a task, if its session still runs, that another session took it. */
    picked(task, previous) {
      if (!previous.sessionId || previous.sessionId === task.sessionId) return;
      if (!findSession(registry, { sessionId: previous.sessionId })) return;
      notifySession(ctx, {
        sessionId: previous.sessionId, sessionName: previous.sessionName,
        message: `[Task ${task.id} "${task.text}" was picked up by session "${task.sessionName || task.sessionId}"]\nStop working on it here; that session owns it now.`,
        event: 'task-picked-notice',
      });
    },
  };
}
