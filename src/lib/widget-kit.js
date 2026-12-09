// Helpers shared by the widget renderers (components/Widgets.jsx and the extra widget files).
import { useMemo } from 'react';
import { useChatFeed, useStats } from './feeds';
import { parseYouTubeId } from './layers';

export const textCss = (l) => ({
  fontFamily: `'${l.font || 'Plus Jakarta Sans'}', system-ui, sans-serif`,
  fontSize: l.fontSize,
  fontWeight: l.weight,
  color: l.color,
  textAlign: l.align,
  background: l.bg || 'transparent',
  borderRadius: l.radius || 0,
  textShadow: l.shadow ? '0 2px 4px rgba(0,0,0,.55), 0 6px 18px rgba(0,0,0,.35)' : 'none',
});
export const justify = (align) => ({ left: 'flex-start', center: 'center', right: 'flex-end' })[align] || 'center';

export function alpha(color, a) {
  const m = /^#([0-9a-f]{6})$/i.exec(color || '');
  if (!m) return color;
  const n = parseInt(m[1], 16);
  return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

export const nf = new Intl.NumberFormat('en');
export const fmtNum = (n) => (n === null || n === undefined || Number.isNaN(n) ? '—' : nf.format(n));
export function fmtDuration(ms) {
  const t = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = String(t % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

export const KIND = {
  superChatEvent: 'super',
  superStickerEvent: 'sticker',
  newSponsorEvent: 'member',
  memberMilestoneChatEvent: 'milestone',
  membershipGiftingEvent: 'gift',
};
export const KIND_ICON = { super: '💸', sticker: '🎟️', member: '⭐', milestone: '🏅', gift: '🎁' };
export const kindOf = (m) => KIND[m.type];
export const eventDetail = (m) =>
  ({ super: m.amount, sticker: m.amount, member: m.level ? `joined · ${m.level}` : 'new member', milestone: `${m.months} months`, gift: `gifted ${m.gifts}` })[kindOf(m)] || '';
export const fill = (tpl, m) =>
  (tpl || '').replace(/\{(\w+)\}/g, (_, k) => String({ name: m.author, amount: m.amount, months: m.months, count: m.gifts, level: m.level }[k] ?? ''));

export const SAMPLE_EVENTS = [
  { id: 'e1', type: 'superChatEvent', author: 'LunaWaves', amount: '₹500.00', micros: 500e6, text: 'Love the stream! 💜' },
  { id: 'e2', type: 'newSponsorEvent', author: 'PixelPanda', level: 'Member' },
  { id: 'e3', type: 'memberMilestoneChatEvent', author: 'NovaGamer', months: 6, text: 'Six months already!' },
  { id: 'e4', type: 'membershipGiftingEvent', author: 'ByteRider', gifts: 5 },
  { id: 'e5', type: 'superStickerEvent', author: 'KikiPlays', amount: '$2.00', micros: 2e6 },
];
export const SAMPLE_STATS = { viewers: 1284, likes: 642, subscribers: 15400, views: 20512, startedAt: new Date(Date.now() - 4523000).toISOString(), live: true };

// The layer's own YouTube URL, else the overlay's stream URL.
export function useLive(layer, stream, editor, { chat = false, stats = false } = {}) {
  const videoId = parseYouTubeId(layer.video || stream?.video);
  const feed = useChatFeed(videoId, chat && !editor);
  const st = useStats(videoId, stats && !editor);
  return { videoId, feed, stats: editor ? SAMPLE_STATS : st };
}


// Supporter events this stream: saved across reloads (see lib/feeds.js), filtered by type.
export function useSupportEvents(feed, editor, enabled) {
  return useMemo(() => {
    const list = editor ? SAMPLE_EVENTS : feed?.supporters || (feed?.messages || []).filter((m) => kindOf(m));
    return list.filter((m) => enabled?.[kindOf(m)] !== false);
  }, [feed, editor, enabled]);
}

export function sessionCounts(feed) {
  const list = feed?.supporters || [];
  return {
    members: list.reduce((n, m) => n + (m.type === 'newSponsorEvent' ? 1 : m.type === 'membershipGiftingEvent' ? m.gifts || 0 : 0), 0),
    supers: list.filter((m) => m.type === 'superChatEvent' || m.type === 'superStickerEvent').length,
  };
}

export const SAMPLE_CHAT = [
  ['PixelPanda', 'GG that was insane 🔥'],
  ['NovaGamer', 'Q: what game is next?'],
  ['LunaWaves', 'hype hype hype'],
  ['ByteRider', '!join'],
  ['KikiPlays', 'love this stream 💜'],
  ['MangoMiles', '!join'],
  ['RetroRaj', 'insane clutch, gg'],
  ['SkyeDraws', 'are you streaming tomorrow?'],
].map(([author, text], i) => ({ id: `s${i}`, type: 'textMessageEvent', author, text, publishedAt: new Date(Date.now() - (8 - i) * 9000).toISOString() }));

// Small deterministic random numbers (same sequence on every overlay for the same seed).
export function seeded(seed) {
  let a = Math.floor(seed) % 2147483647 || 1;
  return () => (a = (a * 48271) % 2147483647) / 2147483647;
}

// Default titles of the scene screen widget.
export const SCENE_PRESETS = {
  starting: ['Starting soon', 'Grab a snack, we’ll be right there'],
  brb: ['Be right back', 'Don’t go anywhere!'],
  ending: ['Thanks for watching!', 'See you next stream 👋'],
  custom: ['Your title here', ''],
};
