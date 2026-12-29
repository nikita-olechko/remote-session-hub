/** Task states: open, waiting (on the user), blocked (on another task) are active; done and failed are closed. */
export const ACTIVE_STATUSES = ['open', 'waiting', 'blocked'];
export const CLOSED_STATUSES = ['done', 'failed'];
export const TASK_STATUSES = [...ACTIVE_STATUSES, ...CLOSED_STATUSES];

export const isActive = (task) => ACTIVE_STATUSES.includes(task?.status);
export const isClosed = (task) => CLOSED_STATUSES.includes(task?.status);
