// Renderers for the widget layers declared in lib/widgets.js. In the studio (editor) the live
// YouTube widgets show sample data so they cost no API quota; on stream they use the shared feeds.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useChatFeed, useNow, useStats } from '../lib/feeds';
import { parseYouTubeId } from '../lib/layers';

/* ---------- helpers ---------- */
const textCss = (l) => ({
  fontFamily: `'${l.font || 'Plus Jakarta Sans'}', system-ui, sans-serif`,
  fontSize: l.fontSize,
  fontWeight: l.weight,
  color: l.color,
  textAlign: l.align,
  background: l.bg || 'transparent',
  borderRadius: l.radius || 0,
  textShadow: l.shadow ? '0 2px 4px rgba(0,0,0,.55), 0 6px 18px rgba(0,0,0,.35)' : 'none',
});
const justify = (align) => ({ left: 'flex-start', center: 'center', right: 'flex-end' })[align] || 'center';

function alpha(color, a) {
  const m = /^#([0-9a-f]{6})$/i.exec(color || '');
  if (!m) return color;
  const n = parseInt(m[1], 16);
  return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

const nf = new Intl.NumberFormat('en');
const fmtNum = (n) => (n === null || n === undefined || Number.isNaN(n) ? '—' : nf.format(n));
function fmtDuration(ms) {
  const t = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = String(t % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

const KIND = {
  superChatEvent: 'super',
  superStickerEvent: 'sticker',
  newSponsorEvent: 'member',
  memberMilestoneChatEvent: 'milestone',
  membershipGiftingEvent: 'gift',
};
const KIND_ICON = { super: '💸', sticker: '🎟️', member: '⭐', milestone: '🏅', gift: '🎁' };
const kindOf = (m) => KIND[m.type];
const eventDetail = (m) =>
  ({ super: m.amount, sticker: m.amount, member: m.level ? `joined · ${m.level}` : 'new member', milestone: `${m.months} months`, gift: `gifted ${m.gifts}` })[kindOf(m)] || '';
const fill = (tpl, m) =>
  (tpl || '').replace(/\{(\w+)\}/g, (_, k) => String({ name: m.author, amount: m.amount, months: m.months, count: m.gifts, level: m.level }[k] ?? ''));

const SAMPLE_EVENTS = [
  { id: 'e1', type: 'superChatEvent', author: 'LunaWaves', amount: '₹500.00', micros: 500e6, text: 'Love the stream! 💜' },
  { id: 'e2', type: 'newSponsorEvent', author: 'PixelPanda', level: 'Member' },
  { id: 'e3', type: 'memberMilestoneChatEvent', author: 'NovaGamer', months: 6, text: 'Six months already!' },
  { id: 'e4', type: 'membershipGiftingEvent', author: 'ByteRider', gifts: 5 },
  { id: 'e5', type: 'superStickerEvent', author: 'KikiPlays', amount: '$2.00', micros: 2e6 },
];
const SAMPLE_STATS = { viewers: 1284, likes: 642, subscribers: 15400, views: 20512, startedAt: new Date(Date.now() - 4523000).toISOString(), live: true };

// The layer's own YouTube URL, else the overlay's stream URL.
function useLive(layer, stream, editor, { chat = false, stats = false } = {}) {
  const videoId = parseYouTubeId(layer.video || stream?.video);
  const feed = useChatFeed(videoId, chat && !editor);
  const st = useStats(videoId, stats && !editor);
  return { videoId, feed, stats: editor ? SAMPLE_STATS : st };
}

function Placeholder({ editor, children }) {
  return editor ? <div className="layer-empty">{children}</div> : null;
}

/* ---------- Basics ---------- */
function Shape({ layer: l }) {
  const a = l.fillOpacity ?? 1;
  const background =
    l.shape === 'frame' ? 'transparent' : l.gradient ? `linear-gradient(${l.angle ?? 135}deg, ${alpha(l.fill, a)}, ${alpha(l.fill2, a)})` : alpha(l.fill, a);
  const radius = l.shape === 'circle' ? '50%' : l.shape === 'pill' ? '9999px' : l.radius || 0;
  return (
    <div
      className="w-fill"
      style={{
        background,
        borderRadius: radius,
        border: l.borderWidth || l.shape === 'frame' ? `${l.borderWidth || 8}px solid ${l.borderColor}` : 'none',
        backdropFilter: l.glass ? 'blur(18px) saturate(1.6)' : undefined,
        WebkitBackdropFilter: l.glass ? 'blur(18px) saturate(1.6)' : undefined,
        boxShadow: l.glow ? `0 0 ${Math.round((l.borderWidth || 8) * 4)}px ${l.shape === 'frame' ? l.borderColor : l.fill}` : undefined,
      }}
    />
  );
}

function Video({ layer: l, editor }) {
  if (!l.src) return <Placeholder editor={editor}>🎞️ Add a video URL or upload</Placeholder>;
  return <video className="layer-media" src={l.src} autoPlay loop={l.loop} muted={l.muted} playsInline style={{ objectFit: l.fit, borderRadius: l.radius || 0 }} />;
}

function Web({ layer: l, editor }) {
  if (!/^https:\/\//.test(l.url || '')) return <Placeholder editor={editor}>🌐 Add a page URL (https://…)</Placeholder>;
  const z = l.zoom || 1;
  return (
    <div className="w-fill" style={{ overflow: 'hidden', borderRadius: l.radius || 0 }}>
      <iframe
        className="w-iframe"
        title={l.name}
        src={l.url}
        allowtransparency="true"
        allow="autoplay"
        style={{ width: `${100 / z}%`, height: `${100 / z}%`, transform: `scale(${z})`, pointerEvents: editor ? 'none' : 'auto' }}
      />
    </div>
  );
}

/* ---------- Time & text ---------- */
function Clock({ layer: l }) {
  const now = useNow(1000);
  const [time, date] = useMemo(() => {
    const opts = { hour: 'numeric', minute: '2-digit', hour12: !l.hour24 };
    if (l.seconds) opts.second = '2-digit';
    let tz = l.timeZone?.trim() || undefined;
    try {
      new Intl.DateTimeFormat('en', { timeZone: tz });
    } catch {
      tz = undefined; // unknown zone: fall back to local time
    }
    const d = new Date(now);
    return [
      new Intl.DateTimeFormat('en', { ...opts, timeZone: tz }).format(d),
      new Intl.DateTimeFormat('en', { weekday: 'short', day: 'numeric', month: 'short', timeZone: tz }).format(d),
    ];
  }, [now, l.hour24, l.seconds, l.timeZone]);
  return (
    <div className="w-text w-stack" style={{ ...textCss(l), alignItems: justify(l.align) }}>
      <span className="w-tabular">{time}</span>
      {l.showDate && <small className="w-sub">{date}</small>}
    </div>
  );
}

function Timer({ layer: l, stream, editor }) {
  const now = useNow(1000);
  const { stats } = useLive(l, stream, editor, { stats: l.mode === 'uptime' });
  const target = Date.parse(l.target) || now;
  let value;
  if (l.mode === 'uptime') value = stats?.startedAt ? fmtDuration(now - Date.parse(stats.startedAt)) : '—';
  else if (l.mode === 'countup') value = fmtDuration(now - target);
  else value = target - now > 0 ? fmtDuration(target - now) : null;
  return (
    <div className="w-text w-stack" style={{ ...textCss(l), alignItems: justify(l.align) }}>
      {value === null ? (
        <span>{l.endText}</span>
      ) : (
        <>
          {l.label && <small className="w-sub">{l.label}</small>}
          <span className="w-tabular">{value}</span>
        </>
      )}
    </div>
  );
}

function Ticker({ layer: l }) {
  const track = useRef(null);
  const [dur, setDur] = useState(20);
  const items = (l.items || '').split('\n').map((s) => s.trim()).filter(Boolean);
  const text = items.join(`  ${l.separator || '•'}  `) + `  ${l.separator || '•'}  `;
  useLayoutEffect(() => {
    const el = track.current;
    if (!el) return;
    // The track holds the text twice; one copy's width over the speed is one loop.
    setDur(Math.max(2, el.scrollWidth / 2 / Math.max(10, l.speed || 120)));
  }, [text, l.speed, l.fontSize, l.font, l.weight]);
  return (
    <div className="w-ticker" style={{ ...textCss(l), textAlign: 'left' }}>
      <div ref={track} className={`w-ticker-track ${l.direction === 'right' ? 'rev' : ''}`} style={{ animationDuration: `${dur}s` }}>
        <span>{text}</span>
        <span aria-hidden>{text}</span>
      </div>
    </div>
  );
}

const PLATFORMS = {
  youtube: ['▶', '#ff0033'],
  instagram: ['◎', 'linear-gradient(45deg,#f9ce34,#ee2a7b,#6228d7)'],
  x: ['𝕏', '#111'],
  twitter: ['𝕏', '#111'],
  tiktok: ['♪', '#111'],
  facebook: ['f', '#1877f2'],
  twitch: ['◆', '#9146ff'],
  discord: ['◉', '#5865f2'],
  threads: ['@', '#111'],
  snapchat: ['👻', '#fffc00'],
  website: ['🌐', '#0ea5e9'],
};
function Socials({ layer: l }) {
  const now = useNow(500);
  const items = (l.items || '')
    .split('\n')
    .map((line) => {
      const i = line.indexOf(':');
      return i > 0 ? [line.slice(0, i).trim().toLowerCase(), line.slice(i + 1).trim()] : ['website', line.trim()];
    })
    .filter(([, h]) => h);
  if (!items.length) return null;
  const idx = Math.floor(now / 1000 / Math.max(1, l.interval || 4)) % items.length;
  const [platform, handle] = items[idx];
  const [glyph, color] = PLATFORMS[platform] || PLATFORMS.website;
  return (
    <div className="w-text" style={{ ...textCss(l), justifyContent: justify(l.align) }}>
      <span key={idx} className="w-social">
        <span className="w-social-icon" style={{ background: color }}>
          {glyph}
        </span>
        {handle}
      </span>
    </div>
  );
}

/* ---------- YouTube live ---------- */
function useSupportEvents(feed, editor, enabled) {
  return useMemo(() => {
    const list = editor ? SAMPLE_EVENTS : (feed?.messages || []).filter((m) => kindOf(m));
    return list.filter((m) => enabled?.[kindOf(m)] !== false);
  }, [feed, editor, enabled]);
}

function AlertCard({ layer: l, m }) {
  const tpl = { super: l.tplSuper, sticker: l.tplSuper, member: l.tplMember, milestone: l.tplMilestone, gift: l.tplGift }[kindOf(m)] || '{name}';
  // Highlight the viewer's name inside the template.
  const parts = tpl.split('{name}');
  return (
    <div className="w-alert" style={{ ...textCss(l), alignItems: justify(l.align) }}>
      {l.image && <img className="w-alert-img" src={l.image} alt="" referrerPolicy="no-referrer" />}
      <div className="w-alert-title">
        {parts.map((p, i) => (
          <span key={i}>
            {fill(p, m)}
            {i < parts.length - 1 && <b style={{ color: l.accent }}>{m.author}</b>}
          </span>
        ))}
      </div>
      {l.showMessage && m.text && <div className="w-alert-msg">{m.text}</div>}
    </div>
  );
}

function Alerts({ layer: l, stream, editor }) {
  const { feed } = useLive(l, stream, editor, { chat: true });
  const [current, setCurrent] = useState(null);
  const queue = useRef([]);
  const seen = useRef(new Set());
  const [mountedAt] = useState(() => Date.now());
  const lastTest = useRef(0);

  // New supporter events join the queue; events already there when the overlay loaded are skipped.
  useEffect(() => {
    for (const m of feed?.messages || []) {
      if (seen.current.has(m.id)) continue;
      seen.current.add(m.id);
      if (!m.backlog && kindOf(m) && l.events?.[kindOf(m)] !== false) queue.current.push(m);
    }
  }, [feed, l.events]);

  // "Send a test alert" from the studio: plays once on every overlay open within the next minute
  // (including one that loads just after the button was pressed); older tests never replay.
  useEffect(() => {
    if (!l.testAt || l.testAt === lastTest.current) return;
    lastTest.current = l.testAt;
    if (Date.now() - l.testAt < 60000) {
      const sample = SAMPLE_EVENTS[Math.floor(Math.random() * 4)];
      queue.current.push({ ...sample, id: `test-${l.testAt}` });
    }
  }, [l.testAt]);

  // Show one alert at a time.
  useEffect(() => {
    const t = setInterval(() => {
      setCurrent((cur) => {
        if (cur && Date.now() - cur.shownAt < (l.duration || 7) * 1000) return cur;
        const next = queue.current.shift();
        if (!next) return null;
        if (l.sound) {
          const audio = new Audio(l.sound);
          audio.volume = l.volume ?? 0.7;
          audio.play().catch(() => {});
        }
        return { ...next, shownAt: Date.now() };
      });
    }, 250);
    return () => clearInterval(t);
  }, [l.duration, l.sound, l.volume]);

  // In the studio, keep a sample on screen so the design can be edited.
  const show = current || (editor ? { ...SAMPLE_EVENTS[0], shownAt: mountedAt } : null);
  if (!show) return null;
  return (
    <div key={show.id + show.shownAt} className="w-fill w-alert-in">
      <AlertCard layer={l} m={show} />
    </div>
  );
}

function Events({ layer: l, stream, editor }) {
  const { feed } = useLive(l, stream, editor, { chat: true });
  const events = useSupportEvents(feed, editor, l.events).slice(-(l.max || 6)).reverse();
  return (
    <div className="w-panel" style={textCss(l)}>
      {l.title && <div className="w-panel-title">{l.title}</div>}
      {events.map((m) => (
        <div key={m.id} className="w-row">
          <span className="w-row-icon">{KIND_ICON[kindOf(m)]}</span>
          <span className="w-row-name">{m.author}</span>
          <span className="w-row-detail">{eventDetail(m)}</span>
        </div>
      ))}
      {!events.length && <div className="w-row w-dim">Waiting for the first supporter…</div>}
    </div>
  );
}

function sessionCounts(feed) {
  const msgs = feed?.messages || [];
  return {
    members: msgs.reduce((n, m) => n + (m.type === 'newSponsorEvent' ? 1 : m.type === 'membershipGiftingEvent' ? m.gifts || 0 : 0), 0),
    supers: msgs.filter((m) => m.type === 'superChatEvent' || m.type === 'superStickerEvent').length,
  };
}

function Goal({ layer: l, stream, editor }) {
  const needsChat = l.source === 'members' || l.source === 'supers';
  const needsStats = ['likes', 'subscribers', 'viewers'].includes(l.source);
  const { feed, stats } = useLive(l, stream, editor, { chat: needsChat, stats: needsStats });
  const target = Math.max(1, l.target || 1);
  let current;
  if (l.source === 'manual') current = l.current || 0;
  else if (editor) current = Math.round(target * 0.62);
  else if (needsStats) current = stats?.[l.source] ?? 0;
  else current = sessionCounts(feed)[l.source] ?? 0;
  const pct = Math.min(100, (current / target) * 100);
  return (
    <div className="w-goal" style={{ ...textCss(l), background: l.bg || 'transparent' }}>
      <div className="w-goal-head" style={{ justifyContent: l.align === 'center' ? 'center' : 'space-between' }}>
        <span>{l.title}</span>
        {l.showNumbers && (
          <span className="w-tabular">
            {fmtNum(current)} / {fmtNum(target)}
          </span>
        )}
      </div>
      <div className="w-goal-track" style={{ background: l.track || 'rgba(255,255,255,.18)' }}>
        <div className="w-goal-bar" style={{ width: `${pct}%`, background: `linear-gradient(90deg, ${l.barColor}, ${l.barColor2 || l.barColor})` }} />
      </div>
    </div>
  );
}

function Stat({ layer: l, stream, editor }) {
  const chatMetrics = ['latestMember', 'latestSuper', 'topSuper', 'chatters', 'messages'];
  const now = useNow(l.metric === 'uptime' ? 1000 : 60000);
  const { feed, stats } = useLive(l, stream, editor, { chat: chatMetrics.includes(l.metric), stats: !chatMetrics.includes(l.metric) });
  const msgs = editor ? [...SAMPLE_EVENTS, { id: 'm', type: 'textMessageEvent', author: 'Viewer' }] : feed?.messages || [];
  const supers = msgs.filter((m) => m.type === 'superChatEvent' || m.type === 'superStickerEvent');
  let value;
  switch (l.metric) {
    case 'uptime':
      value = stats?.startedAt ? fmtDuration(now - Date.parse(stats.startedAt)) : '—';
      break;
    case 'latestMember':
      value = msgs.filter((m) => m.type === 'newSponsorEvent').at(-1)?.author || '—';
      break;
    case 'latestSuper': {
      const s = supers.at(-1);
      value = s ? `${s.author} · ${s.amount}` : '—';
      break;
    }
    case 'topSuper': {
      const s = supers.reduce((best, m) => (!best || (m.micros || 0) > (best.micros || 0) ? m : best), null);
      value = s ? `${s.author} · ${s.amount}` : '—';
      break;
    }
    case 'chatters':
      value = fmtNum(new Set(msgs.map((m) => m.author)).size);
      break;
    case 'messages':
      value = fmtNum(msgs.filter((m) => m.type === 'textMessageEvent').length);
      break;
    default:
      value = fmtNum(stats?.[l.metric]);
  }
  return (
    <div className="w-text" style={{ ...textCss(l), justifyContent: justify(l.align) }}>
      <span>
        {l.prefix}
        <span className="w-tabular">{value}</span>
        {l.suffix}
      </span>
    </div>
  );
}

function Poll({ layer: l, stream, editor }) {
  const { feed } = useLive(l, stream, editor, { chat: true });
  const options = (l.options || '').split('\n').map((s) => s.trim()).filter(Boolean).slice(0, 9);
  const counts = useMemo(() => {
    if (editor) return options.map((_, i) => [12, 7, 4, 3, 2, 1, 1, 1, 1][i]);
    const since = l.startedAt || 0;
    const votes = new Map(); // author → option index (latest vote wins)
    for (const m of feed?.messages || []) {
      if (m.type !== 'textMessageEvent') continue;
      if (since ? Date.parse(m.publishedAt) < since : m.backlog) continue;
      const t = (m.text || '').trim().toLowerCase();
      const n = /^([1-9])\b/.exec(t);
      const i = n ? Number(n[1]) - 1 : options.findIndex((o) => o.toLowerCase() === t);
      if (i >= 0 && i < options.length) votes.set(m.author, i);
    }
    const c = options.map(() => 0);
    votes.forEach((i) => c[i]++);
    return c;
  }, [feed, editor, l.startedAt, l.options]); // eslint-disable-line react-hooks/exhaustive-deps
  const total = counts.reduce((a, b) => a + b, 0);
  return (
    <div className="w-panel" style={textCss(l)}>
      <div className="w-panel-title">{l.question}</div>
      {l.hint && <div className="w-dim w-small">{l.hint}</div>}
      {options.map((o, i) => {
        const pct = total ? Math.round((counts[i] / total) * 100) : 0;
        return (
          <div key={i} className="w-poll-row">
            <div className="w-poll-bar" style={{ width: `${pct}%`, background: alpha(l.barColor, 0.75) }} />
            <span className="w-poll-label">
              <b>{i + 1}</b> {o}
            </span>
            <span className="w-tabular">
              {pct}% · {counts[i]}
            </span>
          </div>
        );
      })}
      <div className="w-dim w-small">{fmtNum(total)} votes</div>
    </div>
  );
}

function Leaderboard({ layer: l, stream, editor }) {
  const { feed } = useLive(l, stream, editor, { chat: true });
  const rows = useMemo(() => {
    if (editor)
      return [
        ['PixelPanda', 42],
        ['NovaGamer', 31],
        ['LunaWaves', 18],
        ['ByteRider', 12],
        ['KikiPlays', 9],
      ];
    const tally = new Map();
    for (const m of feed?.messages || []) {
      const hit = l.metric === 'supers' ? m.type === 'superChatEvent' || m.type === 'superStickerEvent' : m.type === 'textMessageEvent';
      if (hit) tally.set(m.author, (tally.get(m.author) || 0) + 1);
    }
    return [...tally.entries()].sort((a, b) => b[1] - a[1]);
  }, [feed, editor, l.metric]);
  const medal = ['🥇', '🥈', '🥉'];
  return (
    <div className="w-panel" style={textCss(l)}>
      {l.title && <div className="w-panel-title">{l.title}</div>}
      {rows.slice(0, l.max || 5).map(([name, n], i) => (
        <div key={name} className="w-row">
          <span className="w-row-icon">{medal[i] || `${i + 1}.`}</span>
          <span className="w-row-name">{name}</span>
          <span className="w-row-detail w-tabular">{n}</span>
        </div>
      ))}
      {!rows.length && <div className="w-row w-dim">No chat yet…</div>}
    </div>
  );
}

const EMOJI_RE = /\p{Extended_Pictographic}(?:‍\p{Extended_Pictographic}|️|\p{Emoji_Modifier})*/gu;
const DEMO_EMOJI = ['🔥', '😂', '❤️', '🎉', '👏', '😍', '💜', '🚀'];
function EmojiWall({ layer: l, stream, editor }) {
  const { feed } = useLive(l, stream, editor, { chat: true });
  const [items, setItems] = useState([]);
  const seen = useRef(new Set());
  const spawn = (list) =>
    setItems((prev) => {
      const born = Date.now();
      const add = list.flatMap((e) =>
        Array.from({ length: Math.min(5, l.burst || 1) }, (_, i) => ({ id: `${born}-${Math.random()}`, e, x: 4 + Math.random() * 88, delay: i * 0.25, born })),
      );
      return [...prev.filter((p) => born - p.born < (l.duration || 5) * 1000 + 2000), ...add].slice(-(l.maxOnScreen || 40));
    });

  // Live: emojis in new chat messages (custom YouTube emoji images and Unicode emoji).
  useEffect(() => {
    if (editor || !feed) return;
    const found = [];
    for (const m of feed.messages) {
      if (seen.current.has(m.id)) continue;
      seen.current.add(m.id);
      if (m.backlog || !m.text) continue;
      for (const code of m.text.match(/:[\w-]+:/g) || []) if (feed.emojis?.[code]) found.push(feed.emojis[code].url ? { url: feed.emojis[code].url } : { char: feed.emojis[code].char });
      for (const ch of m.text.match(EMOJI_RE) || []) found.push({ char: ch });
    }
    if (found.length) spawn(found.slice(0, 20));
  }, [feed, editor]); // eslint-disable-line react-hooks/exhaustive-deps

  // Studio: a gentle demo so size and speed can be judged.
  useEffect(() => {
    if (!editor) return undefined;
    const t = setInterval(() => spawn([{ char: DEMO_EMOJI[Math.floor(Math.random() * DEMO_EMOJI.length)] }]), 700);
    return () => clearInterval(t);
  }, [editor, l.burst, l.duration, l.maxOnScreen]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="w-fill w-emojiwall">
      {items.map((it) => (
        <span
          key={it.id}
          className="w-emoji-float"
          style={{ left: `${it.x}%`, fontSize: l.size, width: l.size, height: l.size, animationDuration: `${l.duration || 5}s`, animationDelay: `${it.delay}s` }}
        >
          {it.e.url ? <img src={it.e.url} alt="" referrerPolicy="no-referrer" /> : it.e.char}
        </span>
      ))}
    </div>
  );
}

const RENDERERS = {
  shape: Shape,
  video: Video,
  web: Web,
  clock: Clock,
  timer: Timer,
  ticker: Ticker,
  socials: Socials,
  alerts: Alerts,
  events: Events,
  goal: Goal,
  stat: Stat,
  poll: Poll,
  leaderboard: Leaderboard,
  emojiwall: EmojiWall,
};

export default function Widget({ layer, editor, stream }) {
  const R = RENDERERS[layer.type];
  return R ? <R layer={layer} editor={editor} stream={stream} /> : null;
}
