const TOKEN_KEY = 'sp_token';
const USER_KEY = 'sp_user';

export const session = {
  get token() {
    return localStorage.getItem(TOKEN_KEY);
  },
  get user() {
    return localStorage.getItem(USER_KEY);
  },
  set(user, token) {
    localStorage.setItem(USER_KEY, user);
    localStorage.setItem(TOKEN_KEY, token);
  },
  clear() {
    localStorage.removeItem(USER_KEY);
    localStorage.removeItem(TOKEN_KEY);
  },
};

// `timeout` (ms) and `signal` are for the overlay pollers: a request that hangs while the streaming
// app is in the background must give up, so the next poll can run.
async function request(path, { method = 'GET', body, auth = false, timeout = 0, signal } = {}) {
  const headers = {};
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (auth && session.token) headers.authorization = `Bearer ${session.token}`;
  const ctrl = timeout || signal ? new AbortController() : null;
  const timer = timeout ? setTimeout(() => ctrl.abort(), timeout) : 0;
  const onAbort = () => ctrl.abort();
  signal?.addEventListener('abort', onAbort);
  let res;
  let data;
  try {
    res = await fetch(path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined, signal: ctrl?.signal });
    data = await res.json().catch(() => ({}));
  } catch (err) {
    if (ctrl?.signal.aborted) throw Object.assign(new Error('Request timed out'), { status: 0, aborted: true, data: {} });
    throw err;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
  if (!res.ok) throw Object.assign(new Error(data.message || data.error || `Request failed (${res.status})`), { status: res.status, data });
  return data;
}

export const api = {
  login: (username, password) => request('/api/login', { method: 'POST', body: { username, password } }),
  loadMine: () => request('/api/admin/overlay', { auth: true }),
  saveMine: (config) => request('/api/admin/overlay', { method: 'PUT', body: config, auth: true }),
  overlay: (user, since, signal) => request(`/api/overlay/${user}${since ? `?since=${since}` : ''}`, { timeout: 10000, signal }),
  chatStatus: () => request('/api/chat?status=1'),
  stats: (params, signal) => request(`/api/stats?${new URLSearchParams(params)}`, { timeout: 10000, signal }),
  chat: (params, signal) => request(`/api/chat?${new URLSearchParams(params)}`, { timeout: 10000, signal }),
};
