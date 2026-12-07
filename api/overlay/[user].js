// Public, read-only overlay config used by /[username]/preview (OBS browser source).
import { USERS, json, readConfigWithSource } from '../_lib.js';

export async function GET(request) {
  const url = new URL(request.url);
  const user = (url.searchParams.get('user') || url.pathname.split('/').filter(Boolean).pop() || '').toLowerCase();
  if (!USERS.includes(user)) return json({ error: 'Unknown overlay' }, { status: 404 });

  try {
    const { config, source } = await readConfigWithSource(user);
    const headers = { 'x-overlay-source': source };
    const since = Number(url.searchParams.get('since'));
    if (since && since === config.updatedAt) return json({ unchanged: true, updatedAt: since }, { headers });
    return json(config, { headers });
  } catch (err) {
    console.error('read overlay failed', err);
    return json({ error: 'Could not load overlay' }, { status: 502 });
  }
}
