// Authenticated read/write of the signed-in user's own overlay.
import { json, readConfig, userFromRequest, writeConfig } from '../_lib.js';

export async function GET(request) {
  const user = userFromRequest(request);
  if (!user) return json({ error: 'Unauthorized' }, { status: 401 });
  try {
    return json({ user, config: await readConfig(user) });
  } catch (err) {
    console.error('admin read failed', err);
    return json({ error: 'Could not load overlay' }, { status: 502 });
  }
}

export async function PUT(request) {
  const user = userFromRequest(request);
  if (!user) return json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const config = await writeConfig(user, await request.json());
    return json({ ok: true, updatedAt: config.updatedAt });
  } catch (err) {
    console.error('admin write failed', err);
    return json({ error: err.message || 'Save failed' }, { status: err.status || 500 });
  }
}
