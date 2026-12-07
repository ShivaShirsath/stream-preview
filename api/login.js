import { checkCredentials, createToken, json } from './_lib.js';

export async function POST(request) {
  let body = {};
  try {
    body = await request.json();
  } catch {
    /* empty body */
  }
  const user = checkCredentials(body.username, body.password);
  if (!user) return json({ error: 'Invalid username or password' }, { status: 401 });
  return json({ user, token: createToken(user) });
}
