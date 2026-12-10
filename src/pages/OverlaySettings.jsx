// /:user/preview/settings: a read-only overview of an overlay for setting up streaming apps:
// canvas, every layer in stacking order with its size and position, a map of where layers sit,
// ready-made links to run each layer as its own page, and every setting in readable form.
// Uses the same public config as the overlay itself and updates live.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../lib/api';
import { USERS, parseYouTubeId } from '../lib/layers';
import { componentName, layerLinks } from '../lib/layer-view';
import { startPolling } from '../lib/resume';
import { WIDGETS, typeInfo } from '../lib/widgets';
import StylePicker from '../components/StylePicker';
import { THEME_KEY, useMorph } from '../lib/theme';
import '../styles/settings.css';

const POLL_MS = 5000;

// Labels for the original layer types and the shared placement keys (widgets bring their own).
const BASE_LABELS = {
  name: 'Name',
  visible: 'Visible on stream',
  x: 'X',
  y: 'Y',
  w: 'Width',
  h: 'Height',
  rotation: 'Rotation',
  opacity: 'Opacity',
  radius: 'Corner radius',
  src: 'Image URL',
  fit: 'Fit',
  svg: 'SVG code',
  text: 'Text',
  font: 'Font',
  fontSize: 'Font size',
  weight: 'Weight',
  color: 'Text colour',
  align: 'Align',
  shadow: 'Text shadow',
  bg: 'Background',
  video: 'YouTube live URL',
  enter: 'Entrance',
  loop: 'Loop',
  duration: 'Duration (s)',
  delay: 'Delay (s)',
  loopDuration: 'Loop speed (s)',
  mode: 'Mode',
  theme: 'Theme',
  maxMessages: 'Max messages',
  avatars: 'Avatars',
  hideAfter: 'Hide after (s)',
  pollSeconds: 'Poll every (s)',
  darkEmbed: 'Dark embed',
  liveInEditor: 'Live in studio',
};
const PLACEMENT = ['visible', 'x', 'y', 'w', 'h', 'rotation', 'opacity', 'radius'];
const SKIP = new Set(['id', 'type', 'name', 'anim', ...PLACEMENT]);

const humanize = (k) => k.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());
const isColor = (v) => typeof v === 'string' && /^(#[0-9a-f]{3,8}|rgba?\([^)]*\))$/i.test(v.trim());
const isUrl = (v) => typeof v === 'string' && /^https?:\/\/\S+$/.test(v);
const fmtTime = (ms) => new Date(ms).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
function ago(ms) {
  const s = Math.round((Date.now() - ms) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return fmtTime(ms);
}
function ratio(w, h) {
  const g = (a, b) => (b ? g(b, a % b) : a);
  const d = g(w, h) || 1;
  const r = `${w / d}:${h / d}`;
  return r.length <= 7 ? r : (w / h).toFixed(2);
}

function Copy({ text, label = 'Copy' }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="mk-btn mk-btn--sm ls-btn"
      onClick={(e) => {
        e.stopPropagation();
        navigator.clipboard?.writeText(text).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 1200);
        });
      }}
    >
      {done ? '✓' : label}
    </button>
  );
}

function LinkRow({ label, href, note }) {
  return (
    <div className="ls-link">
      <span className="ls-link-label">{label}</span>
      <code title={href}>{href.replace(/^https?:\/\//, '')}</code>
      <Copy text={href} />
      <a className="mk-btn mk-btn--sm ls-btn" href={href} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>
        Open ↗
      </a>
      {note && <small>{note}</small>}
    </div>
  );
}

// One setting value, shown the way a person reads it.
function Value({ k, v, field }) {
  if (v === null || v === undefined || v === '') return <span className="ls-dim">—</span>;
  if (typeof v === 'boolean') return <span className={`ls-bool ${v ? 'on' : 'off'}`}>{v ? 'On' : 'Off'}</span>;
  if (field?.options) {
    const opt = field.options.find(([ov]) => String(ov) === String(v));
    if (opt) return <span>{opt[1]}</span>;
  }
  if (typeof v === 'number') {
    if (/At$/.test(k) && v > 1e12) return <span title={new Date(v).toISOString()}>{fmtTime(v)}</span>;
    if (/At$/.test(k) && v === 0) return <span className="ls-dim">not yet</span>;
    if (field?.percent || k === 'opacity') return <span>{Math.round(v * 100)}%</span>;
    return (
      <span className="ls-num">
        {v.toLocaleString()}
        {field?.unit || (k === 'rotation' ? '°' : '')}
      </span>
    );
  }
  if (typeof v === 'string') {
    if (isColor(v))
      return (
        <span className="ls-color">
          <i style={{ background: v }} />
          {v}
        </span>
      );
    if (/^\d{4}-\d\d-\d\dT/.test(v) && !Number.isNaN(Date.parse(v))) return <span>{fmtTime(Date.parse(v))}</span>;
    if (isUrl(v))
      return (
        <a href={v} target="_blank" rel="noreferrer" className="ls-url">
          {v.length > 70 ? `${v.slice(0, 67)}…` : v}
        </a>
      );
    if (k === 'svg') return <details className="ls-code"><summary>SVG code · {v.length.toLocaleString()} characters</summary><pre>{v}</pre></details>;
    if (v.includes('\n') || v.length > 90) return <pre className="ls-pre">{v}</pre>;
    return <span>{v}</span>;
  }
  if (Array.isArray(v)) return v.length ? <span>{v.map((x) => (typeof x === 'object' ? JSON.stringify(x) : String(x))).join(', ')}</span> : <span className="ls-dim">none</span>;
  if (typeof v === 'object') {
    const entries = Object.entries(v);
    // Checkbox groups ({ super: true, member: false }) as chips.
    if (entries.length && entries.every(([, x]) => typeof x === 'boolean')) {
      const names = Object.fromEntries(field?.options || []);
      return (
        <span className="ls-chips">
          {entries.map(([ck, on]) => (
            <span key={ck} className={`ls-chip ${on ? 'on' : 'off'}`}>
              {names[ck] || humanize(ck)}
            </span>
          ))}
        </span>
      );
    }
    return <pre className="ls-pre">{JSON.stringify(v, null, 2)}</pre>;
  }
  return <span>{String(v)}</span>;
}

function PropTable({ rows }) {
  return (
    <table className="ls-props">
      <tbody>
        {rows.map(([k, label, v, field]) => (
          <tr key={k}>
            <th>{label}</th>
            <td>
              <Value k={k} v={v} field={field} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function LayerDetails({ layer, index, total, canvas, links, open, onToggle }) {
  const info = typeInfo(layer.type);
  const fields = Object.fromEntries((WIDGETS[layer.type]?.fields || []).filter((f) => f.key).map((f) => [f.key, f]));
  const label = (k) => fields[k]?.label || BASE_LABELS[k] || humanize(k);
  // Settings in the order the studio shows them, then anything else stored on the layer.
  const ordered = [...Object.keys(fields), ...Object.keys(layer)].filter((k, i, a) => a.indexOf(k) === i && !SKIP.has(k) && k in layer);
  const content = ordered.flatMap((k) =>
    // The live chat keeps its settings in a nested object: list them one by one.
    k === 'chat' && layer.type === 'chat' && layer.chat ? Object.entries(layer.chat).map(([ck, cv]) => [`chat.${ck}`, BASE_LABELS[ck] || humanize(ck), cv]) : [[k, label(k), layer[k], fields[k]]],
  );
  const placement = PLACEMENT.map((k) => [k, BASE_LABELS[k], layer[k]]);
  const anim = Object.entries(layer.anim || {}).map(([k, v]) => [`anim.${k}`, BASE_LABELS[k] || humanize(k), v]);
  return (
    <details id={`layer-${index + 1}`} className={`mk-surface mk-no-fold ls-card ls-layer ${layer.visible ? '' : 'is-hidden'}`} open={open} onToggle={(e) => onToggle(e.currentTarget.open)}>
      <summary>
        <span className="ls-badge">#{index + 1}</span>
        <span className="ls-layer-icon">{info.icon}</span>
        <span className="ls-layer-name">{layer.name}</span>
        <span className="ls-tag">{componentName(layer.type)}</span>
        {!layer.visible && <span className="ls-tag warn">hidden</span>}
        <span className="ls-layer-meta">
          {layer.w}×{layer.h} at {layer.x}, {layer.y} · {index === total - 1 ? 'top layer' : index === 0 ? 'bottom layer' : `${total - 1 - index} below the top`}
        </span>
      </summary>
      <div className="ls-layer-body">
        <div className="ls-links">
          <LinkRow label="By name" href={links.byName} note="Recommended: keeps working if you reorder layers (not if you rename it)." />
          <LinkRow label="By number" href={links.byNumber} note={`Layer #${index + 1} from the bottom: changes if layers are added, removed or reordered.`} />
          <LinkRow label="Every layer of this kind" href={links.byComponent} />
          <LinkRow label="On the full canvas" href={links.onCanvas} note="Same size and spot as the full overlay: stack several full-size web views." />
          <LinkRow label="Admin panel" href={links.panel} note="The studio for just this layer: its settings and live buttons (log in first)." />
        </div>
        <div className="ls-cols">
          <section>
            <h4>Placement</h4>
            <PropTable rows={placement} />
            <p className="ls-dim ls-small">
              {Math.round((layer.w / canvas.width) * 100)}% × {Math.round((layer.h / canvas.height) * 100)}% of the canvas · ratio {ratio(layer.w, layer.h)}
            </p>
            <h4>Animation</h4>
            <PropTable rows={anim} />
          </section>
          <section>
            <h4>{info.label} settings</h4>
            {content.length ? <PropTable rows={content} /> : <p className="ls-dim">No extra settings.</p>}
          </section>
        </div>
      </div>
    </details>
  );
}

export default function OverlaySettings() {
  const user = (useParams().username || '').toLowerCase();
  const [config, setConfig] = useState(null);
  const [error, setError] = useState('');
  const [picked, setPicked] = useState(null); // layer id shown in the preview pane
  const [openIds, setOpenIds] = useState({});
  const [, setTick] = useState(0); // refreshes "saved … ago"
  const updatedAt = useRef(0);
  // The owner's studio style (config.ui) unless this browser picked one; picking here stays local.
  const theme = useMorph({ storageKey: THEME_KEY });
  const hasLocal = useRef(typeof localStorage !== 'undefined' && localStorage.getItem(THEME_KEY) != null);
  const ownerUi = config?.ui;
  const setTheme = theme.set;
  useEffect(() => {
    if (ownerUi && !hasLocal.current) setTheme(ownerUi);
  }, [ownerUi, setTheme]);

  useEffect(() => {
    document.title = `${user} · overlay settings`;
    if (!USERS.includes(user)) return undefined;
    const stop = startPolling(async (signal) => {
      try {
        const data = await api.overlay(user, updatedAt.current, signal);
        if (!data.unchanged) {
          updatedAt.current = data.updatedAt;
          setConfig(data);
        }
        setError('');
      } catch (err) {
        if (!err.aborted) setError(err.message);
      }
      setTick((t) => t + 1);
      return POLL_MS;
    });
    return stop;
  }, [user]);

  const base = `${window.location.origin}/${user}/preview`;
  const layers = useMemo(() => config?.layers || [], [config]);
  const stackTop = useMemo(() => layers.map((l, i) => ({ l, i })).reverse(), [layers]);

  if (!USERS.includes(user)) return <div className="ls-page mk-app" {...theme.attrs}><p>Unknown overlay “{user}”.</p></div>;
  if (!config) return <div className="ls-page mk-app" {...theme.attrs}><p className="ls-dim">{error || 'Loading overlay…'}</p></div>;

  const { canvas } = config;
  const visible = layers.filter((l) => l.visible).length;
  const videoId = parseYouTubeId(config.stream?.video);
  const sel = layers.find((l) => l.id === picked);
  const selIndex = layers.indexOf(sel);
  const previewSrc = sel ? layerLinks(base, sel, selIndex, layers).byName : base;
  const previewRatio = sel ? sel.w / sel.h : canvas.width / canvas.height;
  const mapW = 240;
  const k = mapW / canvas.width;

  return (
    <div className="ls-page mk-app" {...theme.attrs}>
      <header className="ls-head">
        <div>
          <h1>🎛️ {user}’s overlay</h1>
          <p className="ls-dim">
            Layers, links and settings · updates live {error && <span className="ls-warn">· {error}</span>}
          </p>
        </div>
        <nav>
          <a className="mk-btn mk-btn--sm mk-btn--primary ls-btn" href={base} target="_blank" rel="noreferrer">
            Open full overlay ↗
          </a>
          <Link className="mk-btn mk-btn--sm ls-btn" to="/admin">
            Edit in the studio
          </Link>
          <StylePicker theme={theme} label={false} />
        </nav>
      </header>

      <section className="ls-stats">
        <div className="mk-surface mk-no-fold ls-card">
          <small>Canvas</small>
          <b>
            {canvas.width} × {canvas.height}
          </b>
          <span className="ls-dim">
            {ratio(canvas.width, canvas.height)} · {canvas.height > canvas.width ? 'vertical' : canvas.height === canvas.width ? 'square' : 'horizontal'}
          </span>
        </div>
        <div className="mk-surface mk-no-fold ls-card">
          <small>On stream</small>
          <b>{{ stretch: 'Full screen', contain: 'Fit', cover: 'Fill (crop)' }[canvas.mode] || 'Full screen'}</b>
          <span className="ls-dim">mode: {canvas.mode || 'stretch'}</span>
        </div>
        <div className="mk-surface mk-no-fold ls-card">
          <small>Layers</small>
          <b>{layers.length}</b>
          <span className="ls-dim">
            {visible} visible · {layers.length - visible} hidden
          </span>
        </div>
        <div className="mk-surface mk-no-fold ls-card">
          <small>YouTube stream</small>
          <b>{videoId || 'Not set'}</b>
          {videoId ? (
            <a className="ls-dim" href={`https://www.youtube.com/watch?v=${videoId}`} target="_blank" rel="noreferrer">
              Open on YouTube ↗
            </a>
          ) : (
            <span className="ls-dim">Set it in the studio</span>
          )}
        </div>
        <div className="mk-surface mk-no-fold ls-card">
          <small>Last saved</small>
          <b>{ago(config.updatedAt)}</b>
          <span className="ls-dim">{fmtTime(config.updatedAt)}</span>
        </div>
      </section>

      <section className="ls-main">
        <div className="mk-surface mk-no-fold ls-card ls-side">
          <h2>Map</h2>
          <p className="ls-dim ls-small">Where each layer sits on the canvas. Higher numbers are drawn on top.</p>
          <div className="ls-map" style={{ width: mapW, height: canvas.height * k }}>
            {layers.map((l, i) => (
              <button
                key={l.id}
                type="button"
                className={`ls-map-box ${l.visible ? '' : 'is-hidden'} ${picked === l.id ? 'on' : ''}`}
                style={{ left: l.x * k, top: l.y * k, width: Math.max(4, l.w * k), height: Math.max(4, l.h * k), zIndex: i + 1 }}
                title={`#${i + 1} ${l.name}`}
                onClick={() => setPicked(picked === l.id ? null : l.id)}
              >
                <span>{i + 1}</span>
              </button>
            ))}
          </div>
          <h2>Preview</h2>
          <p className="ls-dim ls-small">{sel ? `#${selIndex + 1} ${sel.name}, as its own page.` : 'The full overlay. Pick a layer to preview it alone.'}</p>
          <div className="ls-preview" style={{ aspectRatio: String(Math.min(3, Math.max(0.3, previewRatio))) }}>
            <iframe key={previewSrc} title="Layer preview" src={previewSrc} loading="lazy" />
          </div>
          {sel && <LinkRow label="This page" href={previewSrc} />}
        </div>

        <div className="mk-surface mk-no-fold ls-card ls-stack">
          <h2>Layers, top to bottom</h2>
          {!layers.length && <p className="ls-dim">No layers yet. Add some in the studio.</p>}
          <table className="ls-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Layer</th>
                <th>Component</th>
                <th>Size</th>
                <th>Position</th>
                <th>Link</th>
              </tr>
            </thead>
            <tbody>
              {stackTop.map(({ l, i }) => {
                const links = layerLinks(base, l, i, layers);
                return (
                  <tr key={l.id} className={`${l.visible ? '' : 'is-hidden'} ${picked === l.id ? 'on' : ''}`} onClick={() => setPicked(picked === l.id ? null : l.id)}>
                    <td>
                      <span className="ls-badge">{i + 1}</span>
                    </td>
                    <td>
                      <span className="ls-layer-icon">{typeInfo(l.type).icon}</span> <b>{l.name}</b>
                      {!l.visible && <span className="ls-tag warn">hidden</span>}
                      <div>
                        <a
                          className="ls-small"
                          href={`#layer-${i + 1}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpenIds((o) => ({ ...o, [l.id]: true }));
                          }}
                        >
                          All settings ↓
                        </a>
                      </div>
                    </td>
                    <td>
                      <code>{componentName(l.type)}</code>
                    </td>
                    <td className="ls-num">
                      {l.w}×{l.h}
                    </td>
                    <td className="ls-num">
                      {l.x}, {l.y}
                      {l.rotation ? ` · ${l.rotation}°` : ''}
                    </td>
                    <td className="ls-actions">
                      <a className="mk-btn mk-btn--sm ls-btn" href={links.panel} target="_blank" rel="noreferrer" title="Admin panel for this layer" onClick={(e) => e.stopPropagation()}>
                        🎛
                      </a>{' '}
                      <Copy text={links.byName} label="Copy link" />
                      <a className="mk-btn mk-btn--sm ls-btn" href={links.byName} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>
                        ↗
                      </a>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          <div className="ls-help">
            <h3>Run any layer as its own page</h3>
            <p>Add each link as its own web view (Camo) or browser source (OBS). Each page only loads what its layer needs and keeps running in the background like the full overlay.</p>
            <ul>
              <li>
                <code>?layer=name</code> one layer by name (recommended) · <code>?l=3</code> by number (1 = bottom) · <code>?component=liveChat</code> every layer of a kind
              </li>
              <li>
                Combine with commas: <code>?l=1,3</code> · <code>?component=liveChat,liveBadge</code>
              </li>
              <li>
                One layer <b>fills its web view</b> and re-flows to fit it (a taller web view shows more chat), never stretched. Several layers are cropped to the box around them.
              </li>
              <li>
                <code>&amp;view=canvas</code> keeps layers where they sit on the full canvas · <code>&amp;mode=contain</code>, <code>cover</code> or <code>stretch</code> to scale the layer’s own box instead
              </li>
              <li>
                <code>{base.replace(/^https?:\/\//, '')}</code> with nothing added is the full overlay, all layers combined.
              </li>
            </ul>
          </div>
        </div>
      </section>

      <section className="ls-details">
        <h2>All settings</h2>
        {stackTop.map(({ l, i }) => (
          <LayerDetails
            key={l.id}
            layer={l}
            index={i}
            total={layers.length}
            canvas={canvas}
            links={layerLinks(base, l, i, layers)}
            open={!!openIds[l.id]}
            onToggle={(o) => setOpenIds((s) => (s[l.id] === o ? s : { ...s, [l.id]: o }))}
          />
        ))}
      </section>
    </div>
  );
}
