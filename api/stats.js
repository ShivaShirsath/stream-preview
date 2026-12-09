// Live stream stats for widgets: concurrent viewers, likes, views and channel subscribers.
// Uses the YouTube Data API v3 (YOUTUBE_API_KEY). Shared per video through the Runtime Cache:
// video stats refresh at most every 60 s (1 quota unit), subscriber count every 5 min (1 unit),
// so a 5-hour stream costs ≈ 360 units however many overlays are open.
import { getCache } from '@vercel/functions';
import { cdnCache, json } from './_lib.js';

const API = 'https://www.googleapis.com/youtube/v3';
const VIDEO_MS = 60_000;
const CHANNEL_MS = 300_000;
const ERROR_MS = 60_000;
const memo = new Map();
const inflight = new Map();

const cache = () => getCache({ namespace: 'stream-preview-stats' });
async function load(key) {
  try {
    const v = await cache().get(key);
    if (v) return v;
  } catch {
    /* memory fallback */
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

const num = (v) => (v === undefined || v === null || v === '' ? null : Number(v));

async function refresh(videoId, state, key) {
  const now = Date.now();
  const next = { ...state };
  if (!state.videoAt || now - state.videoAt > (state.error ? ERROR_MS : VIDEO_MS)) {
    next.videoAt = now;
    const r = await fetch(`${API}/videos?part=snippet,statistics,liveStreamingDetails&id=${videoId}&key=${key}`);
    const data = await r.json();
    const item = data.items?.[0];
    if (!r.ok || !item) {
      next.error = r.ok ? 'not_found' : data?.error?.errors?.[0]?.reason || 'youtube_error';
      return next;
    }
    next.error = null;
    const live = item.liveStreamingDetails || {};
    Object.assign(next, {
      title: item.snippet?.title || '',
      channelId: item.snippet?.channelId || '',
      channelTitle: item.snippet?.channelTitle || '',
      views: num(item.statistics?.viewCount),
      likes: num(item.statistics?.likeCount),
      viewers: num(live.concurrentViewers),
      startedAt: live.actualStartTime || null,
      live: Boolean(live.actualStartTime && !live.actualEndTime),
    });
  }
  if (next.channelId && (!state.channelAt || now - state.channelAt > CHANNEL_MS)) {
    next.channelAt = now;
    const r = await fetch(`${API}/channels?part=statistics&id=${next.channelId}&key=${key}`);
    const data = await r.json();
    const st = data.items?.[0]?.statistics;
    if (r.ok && st) next.subscribers = st.hiddenSubscriberCount ? null : num(st.subscriberCount);
  }
  return next;
}

export async function GET(request) {
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) return json({ error: 'missing_key', message: 'YOUTUBE_API_KEY is not configured' }, { status: 503 });
  const videoId = new URL(request.url).searchParams.get('v') || '';
  if (!/^[\w-]{11}$/.test(videoId)) return json({ error: 'bad_video', message: 'Invalid video ID' }, { status: 400 });

  const cacheKey = `stats:${videoId}`;
  let task = inflight.get(cacheKey);
  if (!task) {
    task = (async () => {
      const state = (await load(cacheKey)) || {};
      const next = await refresh(videoId, state, key).catch(() => ({ ...state, error: 'youtube_error', videoAt: Date.now() }));
      if (next.videoAt !== state.videoAt || next.channelAt !== state.channelAt) await save(cacheKey, next);
      return next;
    })().finally(() => inflight.delete(cacheKey));
    inflight.set(cacheKey, task);
  }
  const s = await task;
  if (s.error && s.views == null) return json({ error: s.error }, { status: s.error === 'not_found' ? 404 : 502 });
  const { title, channelTitle, views, likes, viewers, subscribers, startedAt, live } = s;
  return json({ title, channelTitle, views, likes, viewers, subscribers, startedAt, live, warning: s.error || undefined }, { headers: cdnCache(20) });
}
