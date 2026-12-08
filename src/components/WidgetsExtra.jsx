// Renderers for the second widget pack (lib/widgets-extra.js). Same rules as Widgets.jsx: in the
// studio the live widgets show sample data; on stream they use the shared feeds from lib/feeds.js.
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import qrcode from 'qrcode-generator';
import { useNow } from '../lib/feeds';
import { entrants, hypeRate, wordCounts } from '../lib/chat-games';
import { lines, parsePalette } from '../lib/widget-fields';
import { SCENE_PRESETS } from '../lib/widgets-extra';
import {
  KIND_ICON,
  SAMPLE_CHAT,
  SAMPLE_EVENTS,
  eventDetail,
  fmtDuration,
  fmtNum,
  justify,
  kindOf,
  seeded,
  textCss,
  useLive,
  useSupportEvents,
} from '../lib/widget-kit';

function Placeholder({ editor, children }) {
  return editor ? <div className="layer-empty">{children}</div> : null;
}

const SAMPLE_NAMES = ['PixelPanda', 'NovaGamer', 'LunaWaves', 'ByteRider', 'KikiPlays', 'MangoMiles', 'RetroRaj', 'SkyeDraws'];
const timeOf = (m) => Date.parse(m.publishedAt) || m.at || 0;

// Chat text with YouTube emoji shortcodes drawn as images (map: ':code:' → image URL or character).
function WithEmojis({ text, emojis }) {
  if (!emojis || !Object.keys(emojis).length) return text;
  return String(text)
    .split(/(:[\w-]+:)/g)
    .map((part, i) =>
      emojis[part] ? (
        /^https?:/.test(emojis[part]) ? (
          <img key={i} className="chat-emoji" src={emojis[part]} alt={part} referrerPolicy="no-referrer" />
        ) : (
          <Fragment key={i}>{emojis[part]}</Fragment>
        )
      ) : (
        <Fragment key={i}>{part}</Fragment>
      ),
    );
}

/* ---------- shared: scrolling ticker track (also used by the plain ticker) ---------- */
export function TickerTrack({ layer: l, items, lead = null, sig }) {
  const track = useRef(null);
  const [dur, setDur] = useState(20);
  const sep = `  ${l.separator || '•'}  `;
  const key = sig ?? items.join('\u0001');
  useLayoutEffect(() => {
    const el = track.current;
    if (!el) return;
    // The track holds the items twice; one copy's width over the speed is one loop.
    setDur(Math.max(2, el.scrollWidth / 2 / Math.max(10, l.speed || 120)));
  }, [key, l.speed, l.fontSize, l.font, l.weight, l.separator]);
  const copy = (hidden) => (
    <span aria-hidden={hidden || undefined}>
      {items.map((it, i) => (
        <Fragment key={i}>
          {it}
          {sep}
        </Fragment>
      ))}
    </span>
  );
  return (
    <div className="w-ticker" style={{ ...textCss(l), textAlign: 'left' }}>
      {lead}
      <div className="w-ticker-window">
        <div ref={track} className={`w-ticker-track ${l.direction === 'right' ? 'rev' : ''}`} style={{ animationDuration: `${dur}s` }}>
          {copy(false)}
          {copy(true)}
        </div>
      </div>
    </div>
  );
}

/* ---------- Basics ---------- */
export function QrCode({ layer: l, editor }) {
  const qr = useMemo(() => {
    if (!l.url) return null;
    try {
      const q = qrcode(0, l.ecc || 'M');
      // The library takes one byte per character: hand it UTF-8 so links with any characters work.
      q.addData(String.fromCharCode(...new TextEncoder().encode(String(l.url).slice(0, 1200))));
      q.make();
      const n = q.getModuleCount();
      let d = '';
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
      return { n, d };
    } catch {
      return null;
    }
  }, [l.url, l.ecc]);
  if (!qr) return <Placeholder editor={editor}>🔳 Add a link to turn into a QR code</Placeholder>;
  return (
    <div className="w-qr" style={{ background: l.card, borderRadius: l.radius || 0 }}>
      <svg className="w-qr-code" viewBox={`0 0 ${qr.n} ${qr.n}`} shapeRendering="crispEdges">
        <path d={qr.d} fill={l.fg || '#000'} />
      </svg>
      {l.label && (
        <div className="w-qr-label" style={{ ...textCss(l), background: 'transparent' }}>
          {l.label}
        </div>
      )}
    </div>
  );
}

/* ---------- Time & text ---------- */
export function Counter({ layer: l }) {
  const n = fmtNum(l.count || 0);
  return (
    <div className={`w-text ${l.layout === 'stacked' ? 'w-stack' : ''}`} style={{ ...textCss(l), [l.layout === 'stacked' ? 'alignItems' : 'justifyContent']: justify(l.align) }}>
      {l.layout === 'stacked' ? (
        <>
          <span key={l.count} className="w-tabular w-count-big w-bump">
            {l.icon} {n}
          </span>
          {l.label && <small className="w-sub">{l.label}</small>}
        </>
      ) : (
        <span>
          {l.icon} {l.label}
          {l.label ? ': ' : ' '}
          <span key={l.count} className="w-tabular w-bump">
            {n}
          </span>
        </span>
      )}
    </div>
  );
}

// Open-Meteo: free, no key, allows browser requests. One request per city/units every 15 minutes,
// however many weather widgets show it.
const WMO = [
  [[0], '☀️', '🌙', 'Clear'],
  [[1], '🌤️', '🌙', 'Mostly clear'],
  [[2], '⛅', '☁️', 'Partly cloudy'],
  [[3], '☁️', '☁️', 'Cloudy'],
  [[45, 48], '🌫️', '🌫️', 'Fog'],
  [[51, 53, 55, 56, 57], '🌦️', '🌧️', 'Drizzle'],
  [[61, 63, 65, 66, 67], '🌧️', '🌧️', 'Rain'],
  [[71, 73, 75, 77], '🌨️', '🌨️', 'Snow'],
  [[80, 81, 82], '🌦️', '🌧️', 'Showers'],
  [[85, 86], '🌨️', '🌨️', 'Snow showers'],
  [[95, 96, 99], '⛈️', '⛈️', 'Thunderstorm'],
];
const weatherCache = new Map();
async function getJson(url) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 10000);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`Weather service error ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(t);
  }
}
async function fetchWeather(city, units) {
  const [name, ...rest] = city.split(',');
  const where = rest.join(',').trim().toLowerCase();
  const geo = await getJson(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name.trim())}&count=10&language=en&format=json`);
  const places = geo.results || [];
  const place = (where && places.find((p) => [p.country, p.country_code, p.admin1].some((v) => v && v.toLowerCase().includes(where)))) || places[0];
  if (!place) throw new Error(`City “${city}” not found`);
  const f = units === 'f';
  const w = await getJson(
    `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}` +
      `&current=temperature_2m,relative_humidity_2m,weather_code,is_day,wind_speed_10m&timezone=auto` +
      `&temperature_unit=${f ? 'fahrenheit' : 'celsius'}&wind_speed_unit=${f ? 'mph' : 'kmh'}`,
  );
  const c = w.current || {};
  const row = WMO.find(([codes]) => codes.includes(c.weather_code)) || WMO[3];
  return {
    city: place.name,
    temp: Math.round(c.temperature_2m),
    humidity: c.relative_humidity_2m,
    wind: Math.round(c.wind_speed_10m),
    icon: c.is_day === 0 ? row[2] : row[1],
    desc: row[3],
    units: f ? ['°F', 'mph'] : ['°C', 'km/h'],
  };
}
function useWeather(city, units) {
  const key = `${(city || '').trim().toLowerCase()}|${units}`;
  const [state, setState] = useState(null);
  useEffect(() => {
    if (!city?.trim()) return undefined;
    let alive = true;
    const run = async () => {
      let c = weatherCache.get(key);
      if (!c || Date.now() - c.at > 15 * 60000) {
        c = { at: Date.now(), promise: fetchWeather(city.trim(), units) };
        weatherCache.set(key, c);
        // On failure, try again in a minute rather than in 15.
        c.promise.catch(() => (c.at = Date.now() - 14 * 60000));
      }
      try {
        const data = await c.promise;
        if (alive) setState({ key, data });
      } catch (e) {
        if (alive) setState({ key, error: e.message });
      }
    };
    const first = setTimeout(run, 600); // wait for typing to settle in the studio
    const t = setInterval(run, 60000);
    return () => {
      alive = false;
      clearTimeout(first);
      clearInterval(t);
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return state?.key === key ? state : null;
}
export function Weather({ layer: l, editor }) {
  const w = useWeather(l.city, l.units);
  if (!l.city?.trim()) return <Placeholder editor={editor}>⛅ Add a city</Placeholder>;
  if (!w?.data) return editor ? <div className="layer-empty">{w?.error || '⛅ Loading weather…'}</div> : null;
  const d = w.data;
  const sub = [l.showCity && d.city, l.showDesc && d.desc].filter(Boolean).join(' · ');
  return (
    <div className="w-text w-weather" style={{ ...textCss(l), justifyContent: justify(l.align) }}>
      <span className="w-weather-icon">{d.icon}</span>
      <span className="w-tabular">
        {d.temp}
        {d.units[0]}
      </span>
      {(sub || l.showDetails) && (
        <span className="w-weather-sub">
          {sub && <span>{sub}</span>}
          {l.showDetails && (
            <span>
              💧 {d.humidity}% · 💨 {d.wind} {d.units[1]}
            </span>
          )}
        </span>
      )}
    </div>
  );
}

const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
export function Schedule({ layer: l }) {
  const now = useNow(60000);
  const today = useMemo(() => {
    let tz = l.timeZone?.trim() || undefined;
    try {
      new Intl.DateTimeFormat('en', { timeZone: tz });
    } catch {
      tz = undefined;
    }
    return new Intl.DateTimeFormat('en', { weekday: 'short', timeZone: tz }).format(now).toLowerCase().slice(0, 3);
  }, [now, l.timeZone]);
  const rows = lines(l.items).map((line) => line.split('|').map((x) => x.trim()));
  return (
    <div className="w-panel" style={textCss(l)}>
      {l.title && <div className="w-panel-title">{l.title}</div>}
      <div className="w-sched">
        {rows.map((cells, i) => {
          const isToday = l.highlightToday && DAYS.includes(today) && cells[0].toLowerCase().startsWith(today);
          return (
            <div key={i} className={`w-sched-row ${cells.length < 2 ? 'single' : ''} ${isToday ? 'today' : ''}`} style={isToday ? { '--accent': l.accent } : undefined}>
              {cells.map((c, j) => (
                <span key={j}>{c}</span>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ---------- Scenes ---------- */
const isVideo = (url) => /\.(mp4|webm|mov)(\?|#|$)/i.test(url || '');
export function Scene({ layer: l }) {
  const now = useNow(1000);
  const [pTitle, pSub] = SCENE_PRESETS[l.preset] || SCENE_PRESETS.custom;
  const title = l.title?.trim() || pTitle;
  const subtitle = (l.subtitle || pSub || '').trim();
  const left = (Date.parse(l.target) || 0) - now;
  return (
    <div className="w-fill w-scene" style={{ borderRadius: l.radius || 0 }}>
      {l.bgStyle === 'gradient' && (
        <div className={`w-fill w-scene-bg ${l.animateBg ? 'moving' : ''}`} style={{ background: l.color1, '--c2': l.color2, '--c3': l.color3 }}>
          <span className="blob b1" />
          <span className="blob b2" />
          <span className="blob b3" />
        </div>
      )}
      {l.bgStyle === 'media' &&
        l.bgMedia &&
        (isVideo(l.bgMedia) ? (
          <video className="w-fill w-scene-media" src={l.bgMedia} autoPlay loop muted playsInline />
        ) : (
          <img className={`w-fill w-scene-media ${l.animateBg ? 'drift' : ''}`} src={l.bgMedia} alt="" />
        ))}
      <div className="w-fill w-scene-content" style={{ ...textCss(l), alignItems: justify(l.align), borderRadius: 0 }}>
        <div className="w-scene-title">{title}</div>
        {subtitle && <div className="w-scene-sub">{subtitle}</div>}
        {l.countdown && <div className="w-scene-count w-tabular">{left > 0 ? fmtDuration(left) : l.endText}</div>}
      </div>
    </div>
  );
}

export function LowerThird({ layer: l, editor }) {
  const now = useNow(250);
  const show = Math.max(1, l.showSeconds || 10);
  const hide = Math.max(0, l.hideSeconds || 0);
  // Based on the clock, so every screen slides in at the same moment.
  const visible = editor || !hide || (now / 1000) % (show + hide) < show;
  const card = l.style === 'minimal' || l.style === 'split' ? 'transparent' : l.bg || 'rgba(15,10,40,.78)';
  return (
    <div
      className={`w-lt w-lt-${l.style || 'bar'} from-${l.from || 'left'} ${visible ? 'is-in' : 'is-out'}`}
      style={{ ...textCss(l), background: 'transparent', '--a1': l.accent, '--a2': l.accent2 || l.accent, '--card': l.bg || 'rgba(15,10,40,.78)' }}
    >
      <div className="w-lt-card" style={{ background: card, borderRadius: l.radius || 0, justifyContent: justify(l.align) }}>
        <span className="w-lt-accent" />
        <div className="w-lt-text" style={{ alignItems: justify(l.align) }}>
          <div className="w-lt-title">{l.title}</div>
          {l.subtitle && <div className="w-lt-sub">{l.subtitle}</div>}
        </div>
      </div>
    </div>
  );
}

export function Slideshow({ layer: l, editor }) {
  const imgs = lines(l.images).slice(0, 40);
  const every = Math.max(1, l.interval || 6) * 1000;
  const now = useNow(500);
  if (!imgs.length) return <Placeholder editor={editor}>🖼️ Add image URLs (one per line) or upload</Placeholder>;
  const idx = Math.floor(now / every) % imgs.length;
  const prev = imgs.length > 1 ? (idx - 1 + imgs.length) % imgs.length : -1;
  return (
    <div className={`w-fill w-slides w-slides-${l.transition || 'fade'}`} style={{ borderRadius: l.radius || 0 }}>
      {imgs.map((src, i) => (
        <img
          key={`${i}-${src}`}
          src={src}
          alt=""
          className={i === idx ? 'on' : i === prev ? 'prev' : ''}
          style={{ objectFit: l.fit || 'cover', animationDuration: `${every + 1000}ms` }}
        />
      ))}
    </div>
  );
}

const EFFECT_COLORS = {
  snow: '#ffffff, #eef6ff',
  confetti: '#7c5cff, #ff5fa2, #ffcc33, #22d3ee, #34d399, #f97316',
  hearts: '#ff4d8d, #ff7eb3, #ff2e63, #ffb3c6',
  sparkles: '#fff6c2, #ffe066, #ffffff',
  bubbles: '#bfe9ff, #e0f7ff, #ffffff',
  petals: '#ffc2d9, #ffb3cf, #ffd6e5, #fff0f5',
};
function heartPath(ctx, s) {
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.2);
  ctx.bezierCurveTo(0, -s * 0.45, -s * 0.5, -s * 0.45, -s * 0.5, -s * 0.2);
  ctx.bezierCurveTo(-s * 0.5, s * 0.05, 0, s * 0.25, 0, s * 0.45);
  ctx.bezierCurveTo(0, s * 0.25, s * 0.5, s * 0.05, s * 0.5, -s * 0.2);
  ctx.bezierCurveTo(s * 0.5, -s * 0.45, 0, -s * 0.45, 0, -s * 0.2);
  ctx.fill();
}
function sparklePath(ctx, s) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 ? s * 0.12 : s * 0.5;
    const a = (i * Math.PI) / 4;
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
}
// Particles on a <canvas>, drawn at up to 1600 px on the long side to stay light on phones/iPads.
export function Effects({ layer: l }) {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!ctx) return undefined;
    const res = Math.min(1, 1600 / Math.max(l.w, l.h, 1));
    const W = Math.max(1, Math.round(l.w * res));
    const H = Math.max(1, Math.round(l.h * res));
    canvas.width = W;
    canvas.height = H;
    const kind = EFFECT_COLORS[l.effect] ? l.effect : 'snow';
    const colors = parsePalette(l.colors, EFFECT_COLORS[kind]);
    const base = Math.max(1, (l.size || 14) * res);
    const speed = l.speed || 1;
    const wind = (l.wind || 0) * H * 0.06;
    const rises = kind === 'hearts' || kind === 'bubbles';
    const fall = { snow: 0.1, confetti: 0.16, hearts: 0.09, sparkles: 0, bubbles: 0.07, petals: 0.07 }[kind] * H;
    const make = (anywhere) => {
      const s = base * (0.5 + Math.random());
      return {
        x: Math.random() * W,
        y: anywhere || kind === 'sparkles' ? Math.random() * H : rises ? H + s * 2 : -s * 2,
        s,
        v: fall * (0.6 + Math.random() * 0.8) * (0.7 + s / base / 2),
        rot: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 4,
        ph: Math.random() * Math.PI * 2,
        c: colors[Math.floor(Math.random() * colors.length)],
      };
    };
    const parts = Array.from({ length: Math.min(400, Math.max(1, l.density || 80)) }, () => make(true));
    let last = performance.now();
    let raf;
    const frame = (t) => {
      const dt = Math.min(0.05, (t - last) / 1000) * speed;
      last = t;
      ctx.clearRect(0, 0, W, H);
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        p.ph += dt * 1.6;
        p.rot += p.vr * dt;
        if (kind === 'sparkles') {
          // Twinkle in place, then reappear somewhere else.
          if (p.ph > Math.PI) Object.assign(p, make(true), { ph: 0 });
          ctx.globalAlpha = Math.max(0, Math.sin(p.ph));
          ctx.fillStyle = p.c;
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot * 0.2);
          sparklePath(ctx, p.s * 1.6 * (0.6 + 0.4 * Math.sin(p.ph)));
          ctx.restore();
          continue;
        }
        p.y += (rises ? -p.v : p.v) * dt;
        p.x += (wind + Math.sin(p.ph) * p.s * 2) * dt;
        if (p.x < -60) p.x += W + 120;
        if (p.x > W + 60) p.x -= W + 120;
        if ((rises && p.y < -p.s * 2) || (!rises && p.y > H + p.s * 2)) {
          Object.assign(p, make(false));
          continue;
        }
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.fillStyle = p.c;
        ctx.strokeStyle = p.c;
        if (kind === 'snow') {
          ctx.globalAlpha = 0.85;
          ctx.beginPath();
          ctx.arc(0, 0, p.s / 2, 0, Math.PI * 2);
          ctx.fill();
        } else if (kind === 'confetti') {
          ctx.globalAlpha = 0.95;
          ctx.rotate(p.rot);
          ctx.scale(Math.cos(p.ph * 2), 1);
          ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
        } else if (kind === 'petals') {
          ctx.globalAlpha = 0.9;
          ctx.rotate(p.rot);
          ctx.scale(Math.cos(p.ph), 1);
          ctx.beginPath();
          ctx.ellipse(0, 0, p.s / 2, p.s / 3.2, 0, 0, Math.PI * 2);
          ctx.fill();
        } else if (kind === 'hearts') {
          ctx.globalAlpha = Math.min(1, Math.max(0, p.y / H) * 1.6);
          ctx.rotate(Math.sin(p.ph) * 0.25);
          heartPath(ctx, p.s * 1.4);
        } else {
          ctx.globalAlpha = Math.min(0.8, Math.max(0, p.y / H) * 1.4);
          ctx.lineWidth = Math.max(1, p.s / 12);
          ctx.beginPath();
          ctx.arc(0, 0, p.s / 2, 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha *= 0.8;
          ctx.beginPath();
          ctx.arc(-p.s / 6, -p.s / 6, p.s / 10, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [l.effect, l.density, l.speed, l.size, l.colors, l.wind, l.w, l.h]);
  return <canvas ref={ref} className="w-fill w-effects" />;
}

export function Credits({ layer: l, stream, editor }) {
  const { feed } = useLive(l, stream, editor, { chat: true });
  const box = useRef(null);
  const content = useRef(null);
  const [round, setRound] = useState(0);
  const sections = useMemo(() => {
    const sup = editor ? SAMPLE_EVENTS : feed?.supporters || [];
    const msgs = editor ? [...SAMPLE_CHAT, { author: 'ModMaya', moderator: true, type: 'textMessageEvent' }] : feed?.messages || [];
    const uniq = (arr) => [...new Set(arr.filter(Boolean))];
    const s = l.sections || {};
    const out = [];
    if (s.members !== false) out.push(['New members', uniq(sup.filter((m) => m.type === 'newSponsorEvent').map((m) => m.author))]);
    if (s.supers !== false) {
      const by = new Map();
      for (const m of sup) if (m.type === 'superChatEvent' || m.type === 'superStickerEvent') by.set(m.author, [...(by.get(m.author) || []), m.amount]);
      out.push(['Super Chats', [...by].map(([a, amounts]) => `${a} · ${amounts.join(' + ')}`)]);
    }
    if (s.gifts !== false) {
      const by = new Map();
      for (const m of sup) if (m.type === 'membershipGiftingEvent') by.set(m.author, (by.get(m.author) || 0) + (m.gifts || 1));
      out.push(['Gifted memberships', [...by].map(([a, n]) => `${a} · ${n} gifted`)]);
    }
    if (s.mods !== false) out.push(['Moderators', uniq(msgs.filter((m) => m.moderator).map((m) => m.author))]);
    if (s.chatters !== false) {
      const by = new Map();
      for (const m of msgs) if (m.type === 'textMessageEvent' && m.author) by.set(m.author, (by.get(m.author) || 0) + 1);
      out.push(['Chatters', [...by].sort((a, b) => b[1] - a[1]).slice(0, l.maxChatters || 40).map(([a]) => a)]);
    }
    return out.filter(([, list]) => list.length);
  }, [feed, editor, l.sections, l.maxChatters]);

  // One roll per round: measured at the start, so names that arrive mid-roll join the next one.
  useLayoutEffect(() => {
    const el = content.current;
    const h = box.current?.clientHeight || 0;
    if (!el || !el.animate) return undefined;
    const c = el.scrollHeight;
    const anim = el.animate([{ transform: `translateY(${h}px)` }, { transform: `translateY(${-c}px)` }], {
      duration: ((h + c) / Math.max(5, l.speed || 60)) * 1000,
      easing: 'linear',
      fill: 'forwards',
    });
    anim.onfinish = () => l.loop && setRound((r) => r + 1);
    return () => anim.cancel();
  }, [round, l.speed, l.loop, l.fontSize, l.title, l.extra, l.font, JSON.stringify(l.sections), l.h]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div ref={box} className="w-fill w-credits" style={{ ...textCss(l), borderRadius: l.radius || 0 }}>
      <div ref={content} className="w-credits-roll" style={{ alignItems: justify(l.align) }}>
        {l.title && <div className="w-credits-title">{l.title}</div>}
        {sections.map(([head, names]) => (
          <section key={head} className="w-credits-sec">
            <h5 style={{ color: l.accent }}>{head}</h5>
            {names.map((n) => (
              <div key={n}>{n}</div>
            ))}
          </section>
        ))}
        {l.extra && <div className="w-credits-extra">{l.extra}</div>}
      </div>
    </div>
  );
}

/* ---------- YouTube live ---------- */
function addedSeconds(l, events) {
  let s = 0;
  for (const m of events) {
    if (timeOf(m) < l.startedAt) continue;
    const k = kindOf(m);
    if (k === 'super' || k === 'sticker') s += l.superMode === 'amount' ? ((m.micros || 0) / 1e6) * (l.perAmount || 0) : l.perSuper || 0;
    else if (k === 'member') s += l.perMember || 0;
    else if (k === 'gift') s += (l.perGift || 0) * (m.gifts || 1);
  }
  return Math.round(s);
}
export function Subathon({ layer: l, stream, editor }) {
  const now = useNow(500);
  const { feed } = useLive(l, stream, editor, { chat: !!l.startedAt });
  const events = useMemo(() => (editor || !l.startedAt ? [] : feed?.supporters || []), [editor, l.startedAt, feed]);
  const [flashes, setFlashes] = useState([]);
  const seen = useRef(null);
  const lastBonus = useRef(l.bonus || 0);

  // "+2:00" pops when a supporter (or the studio) adds time.
  useEffect(() => {
    if (!l.showAdded) return;
    if (!seen.current) {
      seen.current = new Set(events.map((m) => m.id));
      return;
    }
    const fresh = events.filter((m) => !seen.current.has(m.id));
    fresh.forEach((m) => seen.current.add(m.id));
    const add = fresh.map((m) => addedSeconds(l, [m])).filter((s) => s > 0);
    if (add.length) setFlashes((f) => [...f, ...add.map((s) => ({ id: Math.random(), s, at: Date.now() }))].slice(-4));
  }, [events]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const diff = (l.bonus || 0) - lastBonus.current;
    lastBonus.current = l.bonus || 0;
    if (diff && l.showAdded && l.startedAt) setFlashes((f) => [...f, { id: Math.random(), s: diff, at: Date.now() }].slice(-4));
  }, [l.bonus]); // eslint-disable-line react-hooks/exhaustive-deps

  let total = (l.startMinutes || 60) * 60 + (l.startedAt ? addedSeconds(l, events) + (l.bonus || 0) : 0);
  if (l.maxHours > 0) total = Math.min(total, l.maxHours * 3600);
  const elapsed = l.startedAt ? (l.pausedAt || now) - l.startedAt - (l.pausedTotal || 0) : 0;
  const left = total * 1000 - elapsed;
  const ended = l.startedAt && left <= 0;
  const live = flashes.filter((f) => now - f.at < 3000);
  return (
    <div className="w-text w-stack" style={{ ...textCss(l), alignItems: justify(l.align), position: 'relative' }}>
      {ended ? (
        <span>{l.endText}</span>
      ) : (
        <>
          {l.label && <small className="w-sub">{l.pausedAt ? `${l.label} · ⏸ paused` : l.label}</small>}
          <span className="w-tabular">{fmtDuration(left)}</span>
          {editor && !l.startedAt && <small className="w-sub">Press ▶ Start in the settings</small>}
        </>
      )}
      {live.map((f) => (
        <span key={f.id} className={`w-sub-added ${f.s < 0 ? 'neg' : ''}`}>
          {f.s < 0 ? '−' : '+'}
          {fmtDuration(Math.abs(f.s) * 1000)}
        </span>
      ))}
    </div>
  );
}

export function SupTicker({ layer: l, stream, editor }) {
  const { feed } = useLive(l, stream, editor, { chat: true });
  const events = useSupportEvents(feed, editor, l.events)
    .slice(-(l.max || 10))
    .reverse();
  const items = events.length
    ? events.map((m) => (
        <span key={m.id}>
          {KIND_ICON[kindOf(m)]} <b style={{ color: l.accent }}>{m.author}</b> {eventDetail(m)}
        </span>
      ))
    : [l.emptyText || ' '];
  const lead = l.label ? (
    <span className="w-tick-badge" style={{ background: l.accent }}>
      {l.label}
    </span>
  ) : null;
  return <TickerTrack layer={l} items={items} lead={lead} sig={events.map((m) => m.id).join() || l.emptyText} />;
}

export function LiveBadge({ layer: l, stream, editor }) {
  const { stats } = useLive(l, stream, editor, { stats: true });
  const offline = !editor && stats?.live === false;
  if (offline && !l.offlineText) return null;
  return (
    <div className="w-text" style={{ ...textCss(l), justifyContent: justify(l.align), background: 'transparent' }}>
      <span className={`w-live w-live-${l.style || 'pill'} ${l.pulse && !offline ? 'pulse' : ''}`} style={{ '--live': offline ? '#6b7280' : l.badgeColor || '#ff1f4b' }}>
        <span className="w-live-dot" />
        <span>{offline ? l.offlineText : l.label}</span>
        {l.showViewers && !offline && stats?.viewers != null && <span className="w-live-count w-tabular">👁 {fmtNum(stats.viewers)}</span>}
      </span>
    </div>
  );
}

export function Graph({ layer: l, stream, editor }) {
  const { stats } = useLive(l, stream, editor, { stats: true });
  const now = useNow(30000);
  const pts = useMemo(() => {
    let h = stats?.history || [];
    if (editor) {
      const rnd = seeded(7);
      h = Array.from({ length: 90 }, (_, i) => ({ t: now - (90 - i) * 40000, viewers: Math.round(900 + i * 6 + Math.sin(i / 6) * 120 + rnd() * 60), likes: 300 + i * 4 }));
    }
    if (l.windowMin) h = h.filter((p) => now - p.t <= l.windowMin * 60000);
    return h.filter((p) => p[l.metric] != null).map((p) => [p.t, p[l.metric]]);
  }, [stats, editor, now, l.windowMin, l.metric]);
  const current = pts.at(-1)?.[1];
  const peak = pts.reduce((m, p) => Math.max(m, p[1]), 0);
  let line = '';
  let area = '';
  if (pts.length > 1) {
    const t0 = pts[0][0];
    const t1 = pts.at(-1)[0];
    const lo = Math.min(...pts.map((p) => p[1]));
    const span = Math.max(1, peak - lo);
    const xy = pts.map(([t, v]) => [((t - t0) / Math.max(1, t1 - t0)) * 1000, 380 - ((v - lo) / span) * 340]);
    line = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');
    area = `${line}L1000 400L0 400Z`;
  }
  const id = `g-${l.id}`;
  return (
    <div className="w-panel w-graph" style={textCss(l)}>
      <div className="w-graph-head">
        {l.title && <span className="w-panel-title">{l.title}</span>}
        {l.showCurrent && <span className="w-graph-now w-tabular">{fmtNum(current)}</span>}
      </div>
      {pts.length > 1 ? (
        <svg className="w-graph-svg" viewBox="0 0 1000 400" preserveAspectRatio="none">
          <defs>
            <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor={l.lineColor} stopOpacity="0.45" />
              <stop offset="1" stopColor={l.lineColor} stopOpacity="0" />
            </linearGradient>
          </defs>
          {l.fillArea && <path d={area} fill={`url(#${id})`} />}
          <path d={line} fill="none" stroke={l.lineColor} strokeWidth="3" vectorEffect="non-scaling-stroke" strokeLinejoin="round" style={{ strokeWidth: '0.12em' }} />
        </svg>
      ) : (
        <div className="w-dim w-small w-graph-empty">Collecting data… one point every 30 seconds</div>
      )}
      {l.showPeak && pts.length > 1 && <div className="w-dim w-small">Peak {fmtNum(peak)}</div>}
    </div>
  );
}

/* ---------- Chat games ---------- */
const ROLL_MS = 2800;
export function Giveaway({ layer: l, stream, editor }) {
  const { feed } = useLive(l, stream, editor, { chat: !!l.openedAt });
  const list = useMemo(() => (editor ? SAMPLE_NAMES.map((name) => ({ name })) : entrants(feed?.messages, l)), [feed, editor, l]);
  const w = l.winner;
  const rollingGuess = !!w && list.length > 1;
  const now = useNow(rollingGuess ? 90 : 1000);
  const rolling = rollingGuess && now - w.at < ROLL_MS;
  const open = l.openedAt && !l.closedAt;
  return (
    <div className="w-panel w-give" style={{ ...textCss(l), alignItems: justify(l.align) }}>
      <div className="w-panel-title">{l.title}</div>
      {l.prize && <div className="w-give-prize">{l.prize}</div>}
      {w ? (
        rolling ? (
          <div className="w-give-roll">{list[Math.floor(now / 90) % list.length].name}</div>
        ) : (
          <div key={w.at} className="w-give-winner w-alert-in">
            <small className="w-sub">🎉 Winner</small>
            <span className="w-give-name" style={{ color: l.accent }}>
              {w.avatar && <img src={w.avatar} alt="" referrerPolicy="no-referrer" />}
              {w.name}
            </span>
          </div>
        )
      ) : (
        <>
          <div className="w-give-cta">
            {open || editor ? (
              <>
                Type <b style={{ color: l.accent }}>{l.keyword}</b> in chat to enter{l.membersOnly ? ' (members only)' : ''}
              </>
            ) : l.openedAt ? (
              'Entries are closed'
            ) : (
              'Starting soon…'
            )}
          </div>
          {(l.openedAt || editor) && <div className="w-dim w-small w-tabular">{fmtNum(list.length)} entered</div>}
        </>
      )}
    </div>
  );
}

const SAMPLE_FEATURED = { id: 'sample', author: 'NovaGamer', text: 'What game are we playing next stream?', amount: '', avatar: '', at: 0 };
export function Qna({ layer: l, editor }) {
  const now = useNow(1000);
  const f = l.featured || (editor ? SAMPLE_FEATURED : null);
  if (!f || (!editor && l.autoHide > 0 && now - f.at > l.autoHide * 1000)) return null;
  return (
    <div key={`${f.id}-${f.at}`} className="w-qna w-alert-in" style={{ ...textCss(l), justifyContent: justify(l.align) }}>
      {l.showAvatar &&
        (f.avatar ? <img className="w-qna-avatar" src={f.avatar} alt="" referrerPolicy="no-referrer" /> : <span className="w-qna-avatar initial">{(f.author || '?')[0]}</span>)}
      <div className="w-qna-body">
        <div className="w-qna-name" style={{ color: l.accent }}>
          {f.author}
          {f.amount && <span className="w-qna-amount">{f.amount}</span>}
        </div>
        <div className="w-qna-text">
          <WithEmojis text={f.text} emojis={f.emojis} />
        </div>
      </div>
    </div>
  );
}

const SAMPLE_WORDS = ['gg', 'hype', 'insane', 'clutch', 'love', 'stream', 'lets', 'goooo', 'nice', 'pog', 'wow', 'music', 'tomorrow', 'next', 'game', 'chat'].map((w, i) => [w, 16 - i]);
const hash = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
export function WordCloud({ layer: l, stream, editor }) {
  const { feed } = useLive(l, stream, editor, { chat: true });
  const now = useNow(5000);
  const words = useMemo(() => {
    const since = l.windowMin > 0 ? now - l.windowMin * 60000 : 0;
    const list = (editor ? SAMPLE_WORDS : wordCounts(feed?.messages, { since, minLength: l.minLength || 3, ignore: l.ignore })).slice(0, l.maxWords || 30);
    // Biggest words in the middle.
    const out = [];
    list.forEach((w, i) => (i % 2 ? out.push(w) : out.unshift(w)));
    return out;
  }, [feed, editor, now, l.windowMin, l.minLength, l.ignore, l.maxWords]);
  const colors = parsePalette(l.palette);
  const top = words.reduce((m, [, c]) => Math.max(m, c), 1);
  const max = l.fontSize || 80;
  if (!words.length) return editor ? null : <div className="w-text w-dim" style={{ ...textCss(l), fontSize: max * 0.35, justifyContent: 'center' }} />;
  return (
    <div className="w-cloud" style={{ ...textCss(l), fontSize: max }}>
      {words.map(([w, c]) => (
        <span key={w} style={{ fontSize: `${(0.28 + 0.72 * Math.sqrt(c / top)).toFixed(3)}em`, color: colors[hash(w) % colors.length] }}>
          {w}
        </span>
      ))}
    </div>
  );
}

export function Hype({ layer: l, stream, editor }) {
  const { feed } = useLive(l, stream, editor, { chat: true });
  const now = useNow(1000);
  const full = Math.max(1, l.fullAt || 60);
  const rate = editor ? Math.round(((Math.sin(now / 2500) + 1) / 2) * full * 1.05) : hypeRate(feed?.messages, now, l.superBoost || 5);
  const pct = Math.min(1, rate / full);
  const levels = lines(l.levels);
  const level = levels.length ? levels[Math.min(levels.length - 1, Math.floor(pct * levels.length))] : '';
  return (
    <div className={`w-goal w-hype ${pct >= 0.8 ? 'hot' : ''}`} style={{ ...textCss(l), '--hot': l.barColor2 }}>
      <div className="w-goal-head" style={{ justifyContent: l.align === 'center' ? 'center' : 'space-between' }}>
        <span>
          {l.label}
          {level && <b className="w-hype-level"> {level}</b>}
        </span>
        {l.showRate && <span className="w-tabular w-small">{rate}/min</span>}
      </div>
      <div className="w-goal-track" style={{ background: 'rgba(255,255,255,.18)' }}>
        <div
          className="w-goal-bar"
          style={{
            width: `${Math.max(2, pct * 100)}%`,
            background: `linear-gradient(90deg, ${l.barColor}, ${l.barColor2})`,
            backgroundSize: `${100 / Math.max(0.02, pct)}% 100%`,
          }}
        />
      </div>
    </div>
  );
}

function wheelAngle(spin, n, seconds) {
  const seg = 360 / n;
  const jitter = (seeded(spin.at)() - 0.5) * seg * 0.7;
  return (5 + Math.round(seconds)) * 360 - ((spin.index + 0.5) * seg + jitter);
}
export function Wheel({ layer: l, stream, editor }) {
  const chatMode = l.source === 'chat';
  const { feed } = useLive(l, stream, editor, { chat: chatMode && !!l.openedAt });
  const live = useMemo(
    () => (chatMode ? (editor ? SAMPLE_NAMES : entrants(feed?.messages, { keyword: l.keyword, openedAt: l.openedAt }).map((e) => e.name)) : lines(l.items)).slice(0, 40),
    [chatMode, editor, feed, l.keyword, l.openedAt, l.items],
  );
  const spin = l.spin;
  // A spin applies while its wheel is still the current one (same list, same chat round).
  const valid = !!spin?.items?.length && (chatMode ? !(l.openedAt > spin.at) : spin.items.join('\n') === live.join('\n'));
  const items = valid ? spin.items : live;
  const n = items.length;
  const seconds = Math.max(2, l.spinSeconds || 6);
  const target = valid ? wheelAngle(spin, n, seconds) : 0;
  const wheel = useRef(null);
  const now = useNow(valid ? 250 : 5000);
  const done = !valid || now - spin.at >= seconds * 1000;

  useLayoutEffect(() => {
    const el = wheel.current;
    if (!el) return undefined;
    el.style.transform = `rotate(${target}deg)`;
    const age = valid ? Date.now() - spin.at : Infinity;
    if (!el.animate || age >= seconds * 1000) return undefined;
    const anim = el.animate([{ transform: 'rotate(0deg)' }, { transform: `rotate(${target}deg)` }], { duration: seconds * 1000, easing: 'cubic-bezier(0.12, 0.6, 0.08, 1)' });
    anim.currentTime = Math.max(0, age);
    return () => anim.cancel();
  }, [spin?.at, valid, target, seconds]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!n) return <Placeholder editor={editor}>🎡 {chatMode ? 'Start collecting names in the settings' : 'Add options (one per line)'}</Placeholder>;
  const colors = parsePalette(l.palette);
  const seg = 360 / n;
  const size = Math.min(l.w, l.h);
  const labelSize = Math.max(5, Math.min(13, 150 / n));
  const point = (deg, r = 100) => [Math.cos(((deg - 90) * Math.PI) / 180) * r, Math.sin(((deg - 90) * Math.PI) / 180) * r];
  return (
    <div className="w-wheel" style={{ fontFamily: textCss(l).fontFamily }}>
      <div className="w-wheel-wrap" style={{ width: size, height: size }}>
        <div ref={wheel} className="w-wheel-disc">
          <svg viewBox="-102 -102 204 204">
            {items.map((it, i) => {
              const [x0, y0] = point(i * seg);
              const [x1, y1] = point((i + 1) * seg);
              // Avoid two neighbouring slices of the same colour where the wheel wraps round.
              let ci = i % colors.length;
              if (n > 1 && i === n - 1 && ci === 0 && colors.length > 1) ci = 1;
              const fillC = colors[ci];
              return n === 1 ? (
                <circle key={i} r="100" fill={fillC} />
              ) : (
                <path key={i} d={`M0 0L${x0} ${y0}A100 100 0 ${seg > 180 ? 1 : 0} 1 ${x1} ${y1}Z`} fill={fillC} stroke="rgba(255,255,255,.55)" strokeWidth="0.6" />
              );
            })}
            {items.map((it, i) => (
              <text
                key={`t${i}`}
                transform={`rotate(${i * seg + seg / 2 - 90}) translate(58 0)`}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={labelSize}
                fontWeight={l.weight || 800}
                fill={l.color || '#fff'}
                stroke="rgba(0,0,0,.35)"
                strokeWidth={labelSize / 9}
                paintOrder="stroke"
              >
                {it.length > 16 ? `${it.slice(0, 15)}…` : it}
              </text>
            ))}
            <circle r="101" fill="none" stroke="#fff" strokeWidth="2.5" />
          </svg>
        </div>
        <svg className="w-wheel-hub" viewBox="-102 -102 204 204">
          <polygon points="-10,-106 10,-106 0,-84" fill="#fff" stroke="rgba(0,0,0,.35)" strokeWidth="1.5" />
          <circle r="13" fill="#fff" stroke="rgba(0,0,0,.2)" strokeWidth="1.5" />
        </svg>
        {valid && done && l.showResult && (
          <div key={spin.at} className="w-wheel-result w-alert-in" style={textCss(l)}>
            🎉 {items[spin.index]}
          </div>
        )}
      </div>
    </div>
  );
}
