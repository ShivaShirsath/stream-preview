// Shared live data for widgets. However many widgets use the same YouTube video, the page polls
// /api/chat and /api/stats once per video (and the server shares one YouTube poller per video).
import { useEffect, useState } from 'react';
import { api } from './api';
import { startPolling } from './resume';

const MAX_MESSAGES = 400;
const MAX_SUPPORTERS = 500;
const MAX_HISTORY = 1200; // 10 hours of stats at one point every 30 s

// Saved on the overlay device per stream, so a reload (Camo, OBS) keeps the subathon time, credits
// and viewer graph instead of starting from zero. Old streams are dropped after two days.
const STORE_MS = 2 * 86400000;
function load(kind, videoId) {
  try {
    const v = JSON.parse(localStorage.getItem(`sp:${kind}:${videoId}`) || 'null');
    return v && Date.now() - v.at < STORE_MS ? v.list : [];
  } catch {
    return [];
  }
}
function save(kind, videoId, list) {
  try {
    localStorage.setItem(`sp:${kind}:${videoId}`, JSON.stringify({ at: Date.now(), list }));
    // Tidy up other streams' entries now and then.
    if (Math.random() < 0.05)
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i);
        if (!k?.startsWith('sp:')) continue;
        const v = JSON.parse(localStorage.getItem(k) || 'null');
        if (!v || Date.now() - v.at > STORE_MS) localStorage.removeItem(k);
      }
  } catch {
    /* storage full or blocked: keep working from memory */
  }
}

const SUPPORT_TYPES = new Set(['superChatEvent', 'superStickerEvent', 'newSponsorEvent', 'memberMilestoneChatEvent', 'membershipGiftingEvent']);
const slim = ({ id, type, author, avatar, amount, micros, currency, level, months, gifts, text, publishedAt, at, backlog }) => ({
  id, type, author, avatar, amount, micros, currency, level, months, gifts, text, publishedAt, at, backlog,
});

function createFeed(fetcher, every) {
  const feeds = new Map(); // key → { state, listeners, stop }
  const subscribe = (key, listener) => {
    let feed = feeds.get(key);
    if (!feed) {
      feed = { state: null, listeners: new Set(), stop: null };
      feeds.set(key, feed);
      feed.stop = startPolling(async (signal) => {
        try {
          feed.state = await fetcher(key, feed.state, signal);
        } catch (err) {
          if (!err.aborted) feed.state = { ...(feed.state || {}), status: err.data?.error || 'error' };
        }
        feed.listeners.forEach((l) => l(feed.state));
        return every(feed.state);
      });
    }
    feed.listeners.add(listener);
    if (feed.state) listener(feed.state);
    return () => {
      feed.listeners.delete(listener);
      if (!feed.listeners.size) {
        feed.stop();
        feeds.delete(key);
      }
    };
  };
  return function useFeed(key, enabled = true) {
    const [state, setState] = useState(null);
    useEffect(() => {
      if (!enabled || !key) return undefined;
      return subscribe(key, (s) => setState(s));
    }, [key, enabled]);
    return enabled && key ? state : null;
  };
}

// Chat feed: every message seen since the page loaded. `backlog` marks messages that were already
// there on first connect, so alerts never replay old events when OBS/Camo reloads the overlay.
export const useChatFeed = createFeed(
  async (videoId, prev, signal) => {
    const data = await api.chat({ v: videoId }, signal);
    const first = !prev?.messages;
    const seen = new Set((prev?.messages || []).map((m) => m.id));
    const at = Date.now();
    const fresh = data.messages.filter((m) => !seen.has(m.id)).map((m) => ({ ...m, at, backlog: first }));
    // Every supporter event this stream (kept across reloads on this device).
    let supporters = prev?.supporters || load('supporters', videoId);
    const known = new Set(supporters.map((m) => m.id));
    const newSupport = fresh.filter((m) => SUPPORT_TYPES.has(m.type) && !known.has(m.id));
    if (newSupport.length) {
      supporters = [...supporters, ...newSupport.map(slim)].slice(-MAX_SUPPORTERS);
      save('supporters', videoId, supporters);
    }
    return {
      supporters,
      status: data.warning || 'live',
      startedAt: prev?.startedAt || at,
      messages: fresh.length ? [...(prev?.messages || []), ...fresh].slice(-MAX_MESSAGES) : prev?.messages || [],
      emojis: { ...(prev?.emojis || {}), ...(data.emojis || {}) },
    };
  },
  (s) => (s?.status === 'missing_key' || s?.status === 'bad_video' ? 60000 : 5000),
);

// Stream stats (viewers, likes, subscribers…). The server caches them, so polling stays cheap.
// `history` keeps one point per poll for the viewer graph.
export const useStats = createFeed(
  async (videoId, prev, signal) => {
    const data = await api.stats({ v: videoId }, signal);
    let history = prev?.history || load('history', videoId);
    if (data.live !== false && (data.viewers != null || data.likes != null)) {
      history = [...history, { t: Date.now(), viewers: data.viewers ?? null, likes: data.likes ?? null }].slice(-MAX_HISTORY);
      save('history', videoId, history);
    }
    return { status: 'live', ...data, history };
  },
  (s) => (s?.status === 'missing_key' ? 120000 : 30000),
);

// Re-render every `ms` (clocks, timers, uptime).
export function useNow(ms = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}
