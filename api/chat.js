// YouTube live chat proxy (official YouTube Data API v3). Keeps the API key server-side.
// Requires the YOUTUBE_API_KEY environment variable.
//
// Quota: liveChatMessages.list costs 5 units and projects get 10,000 units/day (~2,000 calls).
// To survive long streams, upstream calls are SHARED: the latest messages for a video live in the
// Vercel Runtime Cache and YouTube is called at most once per UPSTREAM_SECONDS per video, no matter
// how many overlays / OBS scenes / editors are polling. 10s ≈ 1,800 calls ≈ 9,000 units per 5 hours.
import { getCache } from '@vercel/functions';
import { cdnCache, json } from './_lib.js';

const API = 'https://www.googleapis.com/youtube/v3';
const UPSTREAM_SECONDS = Math.max(5, Number(process.env.CHAT_UPSTREAM_SECONDS) || 10);
const BUFFER = 60; // messages kept per video
const EMOJI_RETRY_MS = 15000; // at most one emoji lookup per video per 15 s
const EMOJI_TRIES = 3; // give up on a shortcode after this many lookups (someone just typed ":foo:")
const SHORTCODE = /:[\w-]+:/g;
const PAGE_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36';
const memo = new Map(); // per-instance fallback if Runtime Cache is unavailable
const inflight = new Map(); // coalesces simultaneous refreshes on one instance

const cache = () => getCache({ namespace: 'stream-preview-chat' });
async function load(key) {
  try {
    const v = await cache().get(key);
    if (v) return v;
  } catch {
    /* fall back to memory */
  }
  return memo.get(key) || null;
}
async function save(key, value) {
  memo.set(key, value);
  try {
    await cache().set(key, value, { ttl: 60 * 60 * 6 });
  } catch {
    /* memory only */
  }
}

// Supporter events are kept even without a message (new members, gifted memberships…).
const EVENT_TYPES = new Set(['superChatEvent', 'superStickerEvent', 'newSponsorEvent', 'memberMilestoneChatEvent', 'membershipGiftingEvent', 'giftMembershipReceivedEvent']);

const mapMessage = (item) => {
  const s = item.snippet || {};
  const a = item.authorDetails || {};
  return {
    id: item.id,
    type: s.type,
    text: s.displayMessage || s.textMessageDetails?.messageText || '',
    amount: s.superChatDetails?.amountDisplayString || s.superStickerDetails?.amountDisplayString || '',
    micros: Number(s.superChatDetails?.amountMicros || s.superStickerDetails?.amountMicros || 0),
    currency: s.superChatDetails?.currency || s.superStickerDetails?.currency || '',
    tier: s.superChatDetails?.tier || s.superStickerDetails?.tier || 0,
    // Membership events (for alerts, event lists and goals)
    level: s.newSponsorDetails?.memberLevelName || s.memberMilestoneChatDetails?.memberLevelName || '',
    months: s.memberMilestoneChatDetails?.memberMonth || 0,
    gifts: s.membershipGiftingDetails?.giftMembershipsCount || 0,
    publishedAt: s.publishedAt,
    author: a.displayName,
    avatar: a.profileImageUrl,
    owner: a.isChatOwner,
    moderator: a.isChatModerator,
    member: a.isChatSponsor,
    verified: a.isVerified,
  };
};

const dedupe = (list) => {
  const seen = new Set();
  return list.filter((m) => !seen.has(m.id) && seen.add(m.id));
};

// YouTube emojis (:hand-pink-waving:, channel member emojis…) reach the Data API only as text
// shortcodes. YouTube's public live chat page carries the recent messages with each emoji's image,
// so when an unknown shortcode shows up we read that page once and remember what it maps to.
// Costs no API quota; if YouTube changes the page, shortcodes simply stay as text.
async function fetchEmojis(videoId) {
  const r = await fetch(`https://www.youtube.com/live_chat?v=${videoId}`, {
    headers: { 'user-agent': PAGE_UA, 'accept-language': 'en-US,en;q=0.9' },
  });
  if (!r.ok) return {};
  const html = await r.text();
  const m = html.match(/(?:window\["ytInitialData"\]|var ytInitialData)\s*=\s*(\{.*?\});\s*<\/script>/s);
  if (!m) return {};
  const found = {};
  const walk = (o) => {
    if (!o || typeof o !== 'object') return;
    if (Array.isArray(o)) return o.forEach(walk);
    if (o.emojiId && Array.isArray(o.shortcuts)) {
      // Custom emoji → image (largest thumbnail); standard emoji → its Unicode character.
      const url = o.image?.thumbnails?.at(-1)?.url;
      // 96 px keeps them crisp at large chat font sizes (YouTube serves any size from the same URL).
      const entry = o.isCustomEmoji
        ? /^https:\/\//.test(url || '') && { url: url.replace(/=w\d+-h\d+/, '=w96-h96'), label: o.shortcuts[0] }
        : { char: o.emojiId };
      if (entry) o.shortcuts.forEach((code) => (found[code] = entry));
      return;
    }
    Object.values(o).forEach(walk);
  };
  walk(JSON.parse(m[1]));
  return found;
}

const unresolved = (state) => {
  const codes = new Set();
  for (const msg of state.messages || []) {
    for (const code of msg.text.match(SHORTCODE) || []) {
      if (!state.emojis?.[code] && (state.emojiMiss?.[code] || 0) < EMOJI_TRIES) codes.add(code);
    }
  }
  return [...codes];
};

async function resolveEmojis(state, videoId, now) {
  const missing = unresolved(state);
  if (!missing.length || now - (state.emojiAt || 0) < EMOJI_RETRY_MS) return;
  state.emojiAt = now;
  try {
    // Keep the map bounded: newest lookups win.
    state.emojis = Object.fromEntries(Object.entries({ ...state.emojis, ...(await fetchEmojis(videoId)) }).slice(-400));
  } catch {
    /* leave shortcodes as text */
  }
  state.emojiMiss = { ...state.emojiMiss };
  for (const code of missing) if (!state.emojis?.[code]) state.emojiMiss[code] = (state.emojiMiss[code] || 0) + 1;
}

async function fetchUpstream(videoId, state, key) {
  let chatId = state?.chatId;
  if (!chatId) {
    const r = await fetch(`${API}/videos?part=liveStreamingDetails&id=${videoId}&key=${key}`);
    const data = await r.json();
    if (!r.ok) return { error: data?.error?.errors?.[0]?.reason || 'youtube_error', message: data?.error?.message };
    chatId = data.items?.[0]?.liveStreamingDetails?.activeLiveChatId;
    if (!chatId) return { error: 'not_live', message: 'No active live chat (not live yet, ended, or chat disabled)' };
  }
  const params = new URLSearchParams({ liveChatId: chatId, part: 'snippet,authorDetails', maxResults: '200', key });
  if (state?.pageToken) params.set('pageToken', state.pageToken);
  const r = await fetch(`${API}/liveChat/messages?${params}`);
  const data = await r.json();
  if (!r.ok) {
    const reason = data?.error?.errors?.[0]?.reason || 'youtube_error';
    // A stale chat id (stream restarted) is re-resolved on the next fetch.
    return { error: reason, message: data?.error?.message, resetChat: reason === 'liveChatNotFound' };
  }
  const fresh = (data.items || []).map(mapMessage).filter((m) => m.text || m.amount || EVENT_TYPES.has(m.type));
  fresh.sort((a, b) => Date.parse(a.publishedAt) - Date.parse(b.publishedAt)); // keep chronological order
  return {
    chatId,
    pageToken: data.nextPageToken || state?.pageToken || '',
    pollMs: data.pollingIntervalMillis || 5000,
    messages: dedupe([...(state?.messages || []), ...fresh]).slice(-BUFFER),
  };
}

async function refreshIfDue(cacheKey, videoId, key) {
  let state = await load(cacheKey);
  const now = Date.now();
  // Errors back off longer (quota: 5 min, not live: 30s) so a waiting overlay doesn't burn quota.
  const wait = state?.error
    ? { quotaExceeded: 300000, dailyLimitExceeded: 300000, not_live: 30000, liveChatEnded: 600000 }[state.error] || 20000
    : Math.max(UPSTREAM_SECONDS * 1000, state?.pollMs || 0);
  if (state && now - state.fetchedAt < wait) return state;
  if (inflight.has(cacheKey)) return inflight.get(cacheKey);

  const task = (async () => {
    // Claim the window first so other instances reuse the current state meanwhile.
    if (state) await save(cacheKey, { ...state, fetchedAt: now });
    const base = state?.error ? { ...state, ...(state.resetChat && { chatId: '', pageToken: '' }) } : state;
    const next = await fetchUpstream(videoId, base, key);
    state = next.error
      ? { ...(state || {}), error: next.error, message: next.message, resetChat: next.resetChat, fetchedAt: now }
      : { ...next, emojis: state?.emojis, emojiMiss: state?.emojiMiss, emojiAt: state?.emojiAt, error: null, fetchedAt: now };
    if (!state.error) await resolveEmojis(state, videoId, now);
    if (state.error === 'not_live') Object.assign(state, { chatId: '', pageToken: '' });
    await save(cacheKey, state);
    return state;
  })().finally(() => inflight.delete(cacheKey));
  inflight.set(cacheKey, task);
  return task;
}

export async function GET(request) {
  const url = new URL(request.url);
  const key = process.env.YOUTUBE_API_KEY;

  if (url.searchParams.has('status')) return json({ apiKey: Boolean(key), upstreamSeconds: UPSTREAM_SECONDS });
  if (!key) return json({ error: 'missing_key', message: 'YOUTUBE_API_KEY is not configured' }, { status: 503 });

  const videoId = url.searchParams.get('v') || '';
  if (!/^[\w-]{11}$/.test(videoId)) return json({ error: 'bad_video', message: 'Invalid video ID' }, { status: 400 });

  const cacheKey = `chat:${videoId}`;
  const state = await (inflight.get(cacheKey) || refreshIfDue(cacheKey, videoId, key));

  if (state.error && !state.messages?.length) {
    const status = { not_live: 404, liveChatEnded: 410, quotaExceeded: 429, dailyLimitExceeded: 429 }[state.error] || 502;
    return json({ error: state.error, message: state.message }, { status });
  }
  // Send only the emoji images the returned messages use.
  const messages = state.messages || [];
  const emojis = {};
  for (const msg of messages) {
    for (const code of msg.text.match(SHORTCODE) || []) if (state.emojis?.[code]) emojis[code] = state.emojis[code];
  }
  return json({ messages, emojis, warning: state.error || undefined }, { headers: cdnCache(3) });
}
