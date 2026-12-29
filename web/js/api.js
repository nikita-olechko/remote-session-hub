export class ApiError extends Error {
  constructor(status, message, data = {}) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

async function upload(url, file) {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': file.type }, body: file, credentials: 'same-origin' });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.message || `Upload failed (${res.status})`, data);
  return data;
}

async function request(method, url, body) {
  const res = await fetch(url, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
    credentials: 'same-origin',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.message || `Request failed (${res.status})`, data);
  return data;
}

export const api = {
  session: () => request('GET', '/api/session'),
  login: (password, code) => request('POST', '/api/login', { password, code }),
  logout: () => request('POST', '/api/logout'),
  machines: () => request('GET', '/api/machines'),
  launch: (machineId, projectId, replace = false, label = '') => request('POST', '/api/launch', { machineId, projectId, replace, label }),
  folders: (machineId, rootId, path) => request('POST', '/api/folders', { machineId, rootId, path }),
  newProject: (machineId, rootId, path, repo, label = '') => request('POST', '/api/projects/new', { machineId, rootId, path, repo, label }),
  uploadAttachment: (file) => upload('/api/attachments', file),
  schedules: () => request('GET', '/api/schedules'),
  usage: () => request('GET', '/api/usage'),
  createSchedule: (task) => request('POST', '/api/schedules', task),
  updateSchedule: (task) => request('POST', '/api/schedules/update', task),
  deleteSchedule: (id) => request('POST', '/api/schedules/delete', { id }),
  history: () => request('GET', '/api/history'),
  scripts: () => request('GET', '/api/scripts'),
  rescheduleHistory: (id, { runAt, asap } = {}) => request('POST', '/api/history/reschedule', { id, runAt, asap }),
  deleteHistory: (id) => request('POST', '/api/history/delete', { id }),
  todos: () => request('GET', '/api/todos'),
  setTodoStatus: (id, status) => request('POST', '/api/todos/status', { id, status }),
  resumeTodo: (id, mode) => request('POST', '/api/todos/resume', { id, mode }),
  deleteTodo: (id) => request('POST', '/api/todos/delete', { id }),
  approvals: () => request('GET', '/api/approvals'),
  decideApproval: (id, approve, action) => request('POST', '/api/approvals/decide', { id, approve, action }),
  autonomy: () => request('GET', '/api/autonomy'),
  setAutonomy: (paused) => request('POST', '/api/autonomy', { paused }),
  inbox: () => request('GET', '/api/inbox'),
  audit: (match) => request('GET', `/api/audit${match ? `?match=${encodeURIComponent(match)}` : ''}`),
};
