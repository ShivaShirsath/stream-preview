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

async function request(path, { method = 'GET', body, auth = false } = {}) {
  const headers = {};
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (auth && session.token) headers.authorization = `Bearer ${session.token}`;
  const res = await fetch(path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.message || data.error || `Request failed (${res.status})`), { status: res.status, data });
  return data;
}

export const api = {
  login: (username, password) => request('/api/login', { method: 'POST', body: { username, password } }),
  loadMine: () => request('/api/admin/overlay', { auth: true }),
  saveMine: (config) => request('/api/admin/overlay', { method: 'PUT', body: config, auth: true }),
  overlay: (user, since) => request(`/api/overlay/${user}${since ? `?since=${since}` : ''}`),
  chatStatus: () => request('/api/chat?status=1'),
  chat: (params) => request(`/api/chat?${new URLSearchParams(params)}`),
};
