// Shared server helpers. Files prefixed with "_" are not exposed as routes by Vercel.
import crypto from 'node:crypto';
import { put, get } from '@vercel/blob';
import { getCache } from '@vercel/functions';

// Hardcoded admin accounts (server-side only; never shipped to the browser bundle).
export const USERS = ['shiva', 'shakti', 'rohan'];
const PASSWORD = 'YouTube@25';

const SECRET =
  process.env.AUTH_SECRET ||
  crypto
    .createHash('sha256')
    .update('stream-preview:' + (process.env.BLOB_READ_WRITE_TOKEN || 'local-dev'))
    .digest('hex');
const TOKEN_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days
const MAX_CONFIG_BYTES = 900 * 1024;

const safeEqual = (a, b) => {
  const ba = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
};

export function checkCredentials(username, password) {
  const user = String(username || '').trim().toLowerCase();
  if (!USERS.includes(user)) return null;
  return safeEqual(password || '', PASSWORD) ? user : null;
}

const sign = (data) => crypto.createHmac('sha256', SECRET).update(data).digest('base64url');

export function createToken(user) {
  const payload = Buffer.from(
    JSON.stringify({ u: user, exp: Math.floor(Date.now() / 1000) + TOKEN_TTL_SECONDS }),
  ).toString('base64url');
  return `${payload}.${sign(payload)}`;
}

export function verifyToken(token) {
  if (!token || typeof token !== 'string') return null;
  const [payload, sig] = token.split('.');
  if (!payload || !sig || !safeEqual(sig, sign(payload))) return null;
  try {
    const { u, exp } = JSON.parse(Buffer.from(payload, 'base64url').toString());
    if (!USERS.includes(u) || exp < Date.now() / 1000) return null;
    return u;
  } catch {
    return null;
  }
}

export function userFromRequest(request) {
  const header = request.headers.get('authorization') || '';
  return verifyToken(header.startsWith('Bearer ') ? header.slice(7) : null);
}

// Short shared caching on Vercel's CDN for the public polling endpoints: however many web views poll
// the same URL (one per layer in Camo, OBS sources, open tabs), the function runs about once per
// `seconds` per region. Browsers still never cache (cache-control: no-store).
export const cdnCache = (seconds) => ({ 'vercel-cdn-cache-control': `max-age=${seconds}` });

export function json(data, init = {}) {
  return Response.json(data, {
    ...init,
    headers: { 'cache-control': 'no-store', ...(init.headers || {}) },
  });
}

export function defaultConfig() {
  return {
    version: 1,
    updatedAt: 0,
    // Vertical 4K by default, filling whatever screen shows it (Camo, OBS, phone apps).
    canvas: { width: 2160, height: 3840, mode: 'stretch' },
    layers: [],
  };
}

// ---- Storage: Vercel Blob (source of truth) + Vercel Runtime Cache (hot reads) ----
const configPath = (user) => `config/${user}.json`;
const cache = () => getCache({ namespace: 'stream-preview' });

// Per-instance memo: even if the Runtime Cache is evicted or paused, an instance reads Blob
// at most once per MEMO_MS instead of on every overlay poll (protects the Blob op quota).
const MEMO_MS = 3000;
const memo = new Map();

export async function readConfigWithSource(user, { fresh = false } = {}) {
  const key = configPath(user);
  if (!fresh) {
    const m = memo.get(key);
    if (m && Date.now() - m.at < MEMO_MS) return { config: m.config, source: 'memo' };
    try {
      const hit = await cache().get(key);
      if (hit) {
        memo.set(key, { config: hit, at: Date.now() });
        return { config: hit, source: 'cache' };
      }
    } catch {
      /* cache unavailable: fall through to Blob */
    }
  }
  // Consistent origin read; errors propagate so a transient failure never caches an empty overlay.
  const res = await get(key, { access: 'public', useCache: false });
  const config = res && res.statusCode === 200 ? await new Response(res.stream).json() : defaultConfig();
  memo.set(key, { config, at: Date.now() });
  try {
    await cache().set(key, config, { ttl: 60 * 60 * 24, tags: [`overlay-${user}`] });
  } catch {
    /* ignore */
  }
  return { config, source: 'blob' };
}

export async function readConfig(user, opts) {
  return (await readConfigWithSource(user, opts)).config;
}

function canvasSize(c = {}) {
  const width = clampInt(c.width, 240, 3840, 2160);
  const height = clampInt(c.height, 240, width > 2160 ? 2160 : 3840, 3840);
  return { width, height };
}

function cleanUi(ui) {
  if (!ui || typeof ui !== 'object') return undefined;
  const morph = String(ui.morph || '').replace(/[^a-z0-9-]/g, '').slice(0, 24);
  const scheme = ['light', 'dark', 'auto'].includes(ui.scheme) ? ui.scheme : 'light';
  return morph ? { morph, scheme } : undefined;
}

export async function writeConfig(user, input) {
  if (!input || typeof input !== 'object' || !Array.isArray(input.layers)) {
    throw Object.assign(new Error('Invalid overlay config'), { status: 400 });
  }
  const config = {
    version: 1,
    updatedAt: Date.now(),
    canvas: {
      // Within 4K either way: each side 240–3840, and only one side may exceed 2160.
      ...canvasSize(input.canvas),
      // How /:user/preview fills its screen: stretch (full screen, default), contain (fit) or cover (crop).
      // Stored as `mode`; the older `fit` field (default contain) is dropped so overlays fill the screen.
      mode: ['contain', 'cover', 'stretch'].includes(input.canvas?.mode) ? input.canvas.mode : 'stretch',
    },
    // The YouTube live stream every widget (chat, alerts, goals, stats) follows unless it sets its own.
    stream: { video: String(input.stream?.video || '').slice(0, 300) },
    layers: input.layers.slice(0, 100),
    // The owner's studio style (morphkit morph + colour scheme); the settings page uses it too.
    ui: cleanUi(input.ui),
  };
  const body = JSON.stringify(config);
  if (Buffer.byteLength(body) > MAX_CONFIG_BYTES) {
    throw Object.assign(new Error('Overlay is too large (keep pasted SVGs small or upload them as files)'), {
      status: 413,
    });
  }
  await put(configPath(user), body, {
    access: 'public',
    allowOverwrite: true,
    addRandomSuffix: false,
    contentType: 'application/json',
    cacheControlMaxAge: 60,
  });
  memo.set(configPath(user), { config, at: Date.now() });
  try {
    await cache().set(configPath(user), config, { ttl: 60 * 60 * 24, tags: [`overlay-${user}`] });
  } catch {
    /* ignore */
  }
  return config;
}

function clampInt(value, min, max, fallback) {
  const n = Math.round(Number(value));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}
