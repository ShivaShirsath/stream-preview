// Shared live data for widgets. However many widgets use the same YouTube video, the page polls
// /api/chat and /api/stats once per video (and the server shares one YouTube poller per video).
import { useEffect, useState } from 'react';
import { api } from './api';
import { startPolling } from './resume';

const MAX_MESSAGES = 400;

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
    return {
      status: data.warning || 'live',
      startedAt: prev?.startedAt || at,
      messages: fresh.length ? [...(prev?.messages || []), ...fresh].slice(-MAX_MESSAGES) : prev?.messages || [],
      emojis: { ...(prev?.emojis || {}), ...(data.emojis || {}) },
    };
  },
  (s) => (s?.status === 'missing_key' || s?.status === 'bad_video' ? 60000 : 5000),
);

// Stream stats (viewers, likes, subscribers…). The server caches them, so polling stays cheap.
export const useStats = createFeed(
  async (videoId, _prev, signal) => ({ status: 'live', ...(await api.stats({ v: videoId }, signal)) }),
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
