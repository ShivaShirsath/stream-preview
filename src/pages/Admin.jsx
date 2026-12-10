import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { upload } from '@vercel/blob/client';
import GlassSurface from '../components/GlassSurface';
import Logo from '../components/Logo';
import StylePicker from '../components/StylePicker';
import OverlayStage from '../components/OverlayStage';
import { api, session } from '../lib/api';
import {
  CANVAS_MIN,
  CANVAS_PRESETS,
  canvasMaxFor,
  FIT_MODES,
  ENTER_ANIMATIONS,
  FONTS,
  LOOP_ANIMATIONS,
  parseYouTubeId,
} from '../lib/layers';
import { ALL_TYPES, GROUPS, WIDGETS, createAnyLayer, typeInfo } from '../lib/widgets';
import { lines } from '../lib/widget-fields';
import { componentName, layerLinks, parseSelection, selectLayers } from '../lib/layer-view';
import { GiveawayControl, QnaControl, WheelControl } from '../components/WidgetControls';

// Live studio panels for the chat games, by the `name` of their { type: 'control' } field.
const WIDGET_CONTROLS = { giveaway: GiveawayControl, qna: QnaControl, wheel: WheelControl };

const SAVE_DEBOUNCE_MS = 1200;

/* ---------- small form controls ---------- */
function Field({ label, children, hint }) {
  return (
    <label className="mk-field field">
      <span>{label}</span>
      {children}
      {hint && <small className="muted">{hint}</small>}
    </label>
  );
}
function Num({ label, value, onChange, min, max, step = 1 }) {
  return (
    <Field label={label}>
      <input
        className="mk-input"
        type="number"
        value={value ?? 0}
        min={min}
        max={max}
        step={step}
        onChange={(e) => onChange(e.target.value === '' ? 0 : Number(e.target.value))}
      />
    </Field>
  );
}
function Select({ label, value, onChange, options }) {
  return (
    <Field label={label}>
      <select className="mk-input" value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([v, t]) => (
          <option key={v} value={v}>
            {t}
          </option>
        ))}
      </select>
    </Field>
  );
}
function Toggle({ label, checked, onChange }) {
  return (
    <label className="mk-toggle toggle">
      <input type="checkbox" checked={!!checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="mk-toggle__track">
        <span className="mk-toggle__thumb" />
      </span>
      <span>{label}</span>
    </label>
  );
}
function Range({ label, value, onChange, min, max, step, format = (v) => v }) {
  return (
    <Field label={`${label} · ${format(value)}`}>
      <input className="mk-range" type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </Field>
  );
}

/* ---------- inspector ---------- */
// Uploads a file to Vercel Blob (images, videos, sounds) and hands back its public URL.
function useUploader(user, onDone) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const onFile = async (file) => {
    if (!file) return;
    setBusy(true);
    setErr('');
    try {
      const safe = file.name.toLowerCase().replace(/[^a-z0-9._-]+/g, '-');
      const blob = await upload(`assets/${user}/${safe}`, file, {
        access: 'public',
        handleUploadUrl: '/api/upload',
        clientPayload: session.token,
        contentType: file.type,
      });
      onDone(blob.url);
    } catch (e) {
      setErr(e.message || 'Upload failed');
    } finally {
      setBusy(false);
    }
  };
  return { busy, err, onFile };
}

function ImageInspector({ layer, update, user }) {
  const { busy, err, onFile } = useUploader(user, (src) => update({ src }));
  return (
    <>
      <Field label="Image URL" hint="PNG, transparent PNG/WebP, GIF, APNG, animated WebP or SVG">
        <input className="mk-input" value={layer.src} placeholder="https://…" onChange={(e) => update({ src: e.target.value.trim() })} />
      </Field>
      <label className={`mk-btn mk-btn--block ${busy ? 'is-busy' : ''}`}>
        {busy ? 'Uploading…' : '⬆️ Upload file'}
        <input hidden type="file" accept="image/*,.svg,.gif,.apng,.webp" onChange={(e) => onFile(e.target.files?.[0])} disabled={busy} />
      </label>
      {err && <div className="mk-alert mk-alert--danger alert">{err}</div>}
      <Select
        label="Fit"
        value={layer.fit}
        onChange={(fit) => update({ fit })}
        options={[
          ['contain', 'Contain'],
          ['cover', 'Cover (crop)'],
          ['fill', 'Stretch'],
        ]}
      />
    </>
  );
}

function SvgInspector({ layer, update }) {
  const onFile = (file) => file && file.text().then((svg) => update({ svg }));
  return (
    <>
      <Field label="SVG code" hint="CSS & SMIL animations play. Scripts are ignored for safety.">
        <textarea className="mk-input mk-input--code" rows={9} value={layer.svg} onChange={(e) => update({ svg: e.target.value })} spellCheck={false} />
      </Field>
      <label className="mk-btn mk-btn--block">
        📄 Load .svg file
        <input hidden type="file" accept=".svg,image/svg+xml" onChange={(e) => onFile(e.target.files?.[0])} />
      </label>
    </>
  );
}

function TextInspector({ layer, update }) {
  return (
    <>
      <Field label="Text">
        <textarea className="mk-input" rows={3} value={layer.text} onChange={(e) => update({ text: e.target.value })} />
      </Field>
      <div className="grid-2">
        <Num label="Font size" value={layer.fontSize} onChange={(fontSize) => update({ fontSize })} min={8} />
        <Select
          label="Weight"
          value={String(layer.weight)}
          onChange={(w) => update({ weight: Number(w) })}
          options={[400, 500, 600, 700, 800, 900].map((w) => [String(w), String(w)])}
        />
      </div>
      <Select label="Font" value={layer.font} onChange={(font) => update({ font })} options={FONTS.map((f) => [f, f])} />
      <div className="grid-2">
        <Field label="Color">
          <input className="mk-input mk-input--color" type="color" value={layer.color} onChange={(e) => update({ color: e.target.value })} />
        </Field>
        <Select
          label="Align"
          value={layer.align}
          onChange={(align) => update({ align })}
          options={[
            ['left', 'Left'],
            ['center', 'Center'],
            ['right', 'Right'],
          ]}
        />
      </div>
      <Toggle label="Text shadow" checked={layer.shadow} onChange={(shadow) => update({ shadow })} />
      <Toggle label="Background pill" checked={!!layer.bg} onChange={(on) => update({ bg: on ? 'rgba(15,10,40,0.55)' : '' })} />
    </>
  );
}

function ChatInspector({ layer, update }) {
  const chat = layer.chat;
  const set = (patch) => update({ chat: { ...chat, ...patch } });
  const id = parseYouTubeId(chat.video);
  const [apiKey, setApiKey] = useState(null);
  const [upstream, setUpstream] = useState(10);
  useEffect(() => {
    api.chatStatus().then(
      (s) => {
        setApiKey(s.apiKey);
        setUpstream(s.upstreamSeconds || 10);
      },
      () => setApiKey(false),
    );
  }, []);
  return (
    <>
      <Field label="YouTube live video URL or ID" hint={chat.video ? (id ? `✅ Video ID: ${id}` : '⚠️ Could not find a video ID') : 'e.g. https://youtube.com/live/abc123XYZ00'}>
        <input className="mk-input" value={chat.video} placeholder="https://www.youtube.com/watch?v=…" onChange={(e) => set({ video: e.target.value })} />
      </Field>
      <Select
        label="Chat source"
        value={chat.mode}
        onChange={(mode) => set({ mode })}
        options={[
          ['api', 'Styled & transparent (YouTube API)'],
          ['embed', 'YouTube chat embed (no setup)'],
        ]}
      />
      {chat.mode === 'api' ? (
        <>
          <div className={`mk-alert mk-alert--info info ${apiKey === false ? 'mk-alert--warn' : ''}`}>
            {apiKey === null && 'Checking server…'}
            {apiKey === true && `✅ YouTube API key configured. The server calls YouTube at most every ${upstream}s per video (shared by all overlays), ≈ ${Math.round((5 * 3600) / upstream) * 5} of the 10,000 daily quota units per 5-hour stream.`}
            {apiKey === false && '⚠️ Needs a YouTube Data API v3 key set as YOUTUBE_API_KEY in Vercel env vars.'}
          </div>
          <Select
            label="Theme"
            value={chat.theme}
            onChange={(theme) => set({ theme })}
            options={[
              ['glass', 'Glass cards'],
              ['bubble', 'Clay bubbles'],
              ['minimal', 'Minimal (text only)'],
            ]}
          />
          <div className="grid-2">
            <Num label="Font size" value={chat.fontSize} onChange={(fontSize) => set({ fontSize })} min={10} max={60} />
            <Num label="Max messages" value={chat.maxMessages} onChange={(maxMessages) => set({ maxMessages })} min={1} max={50} />
            <Num label="Hide after (s, 0 = never)" value={chat.hideAfter} onChange={(hideAfter) => set({ hideAfter })} min={0} />
            <Num label="Refresh every (s)" value={chat.pollSeconds} onChange={(pollSeconds) => set({ pollSeconds })} min={3} max={60} />
          </div>
          <Toggle label="Show avatars" checked={chat.avatars} onChange={(avatars) => set({ avatars })} />
        </>
      ) : (
        <>
          <div className="mk-alert mk-alert--info info">YouTube’s own chat box in an iframe. Works without an API key, but it can’t be restyled or made transparent.</div>
          <Toggle label="Dark theme" checked={chat.darkEmbed} onChange={(darkEmbed) => set({ darkEmbed })} />
        </>
      )}
      <Toggle label="Show live chat in editor (uses API quota)" checked={chat.liveInEditor} onChange={(liveInEditor) => set({ liveInEditor })} />
    </>
  );
}

// URL box + upload button for widget media (alert GIFs, sounds, videos).
function MediaField({ field, value, onChange, user }) {
  const { busy, err, onFile } = useUploader(user, onChange);
  return (
    <>
      <Field label={field.label} hint={field.hint}>
        <input className="mk-input" value={value || ''} placeholder={field.placeholder || 'https://…'} onChange={(e) => onChange(e.target.value.trim())} />
      </Field>
      <label className={`mk-btn mk-btn--sm mk-btn--block ${busy ? 'is-busy' : ''}`}>
        {busy ? 'Uploading…' : '⬆️ Upload file'}
        <input hidden type="file" accept={field.accept} onChange={(e) => onFile(e.target.files?.[0])} disabled={busy} />
      </label>
      {err && <div className="mk-alert mk-alert--danger alert">{err}</div>}
    </>
  );
}

// Uploads a file and adds its URL as a new line of another field (slideshow images).
function UploadAppend({ field, layer, update, user }) {
  const { busy, err, onFile } = useUploader(user, (url) => update({ [field.appendTo]: [...lines(layer[field.appendTo]), url].join('\n') }));
  return (
    <>
      <label className={`mk-btn mk-btn--sm mk-btn--block ${busy ? 'is-busy' : ''}`}>
        {busy ? 'Uploading…' : field.label}
        <input hidden type="file" accept={field.accept} onChange={(e) => onFile(e.target.files?.[0])} disabled={busy} />
      </label>
      {err && <div className="mk-alert mk-alert--danger alert">{err}</div>}
    </>
  );
}

const labelOf = (label, layer) => (typeof label === 'function' ? label(layer) : label);

const toLocalInput = (iso) => {
  const d = new Date(iso || Date.now());
  return Number.isNaN(d.getTime()) ? '' : new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
const hexOf = (c, fallback) => (/^#[0-9a-f]{6}$/i.test(c || '') ? c : fallback);
const rgba = (hex, a) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};

// Builds a widget's settings from its `fields` list in lib/widgets.js. `half` fields pair up in two columns.
function SchemaFields({ layer, update, user, stream }) {
  const fields = WIDGETS[layer.type].fields.filter((f) => !f.hideIf?.(layer));
  const control = (f, i) => {
    const v = layer[f.key];
    const set = (val) => update({ [f.key]: val });
    switch (f.type) {
      case undefined:
        return (
          <div key={i} className="schema-section">
            <h4>{f.section}</h4>
            {f.hint && <small className="muted">{f.hint}</small>}
          </div>
        );
      case 'text':
        return (
          <Field key={i} label={f.label} hint={f.hint}>
            <input className="mk-input" value={v ?? ''} placeholder={f.placeholder} onChange={(e) => set(e.target.value)} />
          </Field>
        );
      case 'textarea':
        return (
          <Field key={i} label={f.label} hint={f.hint}>
            <textarea className="mk-input" rows={f.rows || 3} value={v ?? ''} onChange={(e) => set(e.target.value)} />
          </Field>
        );
      case 'number':
        return <Num key={i} label={f.label} value={v} min={f.min} max={f.max} step={f.step} onChange={set} />;
      case 'color':
        return (
          <Field key={i} label={f.label}>
            <input className="mk-input mk-input--color" type="color" value={hexOf(v, '#ffffff')} onChange={(e) => set(e.target.value)} />
          </Field>
        );
      case 'colorOptional':
        return (
          <div key={i} className="schema-optional">
            <Toggle label={f.label} checked={!!v} onChange={(on) => set(on ? f.fallback : '')} />
            {!!v && (
              <input
                className="mk-input mk-input--color"
                type="color"
                title="Background colour (60% opacity)"
                value={hexOf(v, '#0f0a28')}
                onChange={(e) => set(rgba(e.target.value, 0.6))}
              />
            )}
          </div>
        );
      case 'select':
        return (
          <Select
            key={i}
            label={f.label}
            value={String(v)}
            onChange={(val) => set(f.number ? Number(val) : val)}
            options={f.options.map(([ov, ol]) => [String(ov), ol])}
          />
        );
      case 'toggle':
        return <Toggle key={i} label={f.label} checked={v} onChange={set} />;
      case 'range':
        return (
          <Range
            key={i}
            label={f.label}
            value={v ?? f.min}
            min={f.min}
            max={f.max}
            step={f.step}
            onChange={set}
            format={(x) => (f.percent ? `${Math.round(x * 100)}%` : `${x}${f.unit || ''}`)}
          />
        );
      case 'datetime':
        return (
          <Field key={i} label={f.label} hint={f.hint}>
            <input className="mk-input" type="datetime-local" value={toLocalInput(v)} onChange={(e) => e.target.value && set(new Date(e.target.value).toISOString())} />
          </Field>
        );
      case 'checks':
        return (
          <Field key={i} label={f.label}>
            <div className="schema-checks">
              {f.options.map(([ck, cl]) => (
                <Toggle key={ck} label={cl} checked={v?.[ck] !== false} onChange={(on) => set({ ...v, [ck]: on })} />
              ))}
            </div>
          </Field>
        );
      case 'media':
        return <MediaField key={i} field={f} value={v} onChange={set} user={user} />;
      case 'action':
        return (
          <div key={i} className="schema-action">
            <button type="button" className="mk-btn mk-btn--primary mk-btn--block" onClick={() => update(f.patch(layer), { now: true })}>
              {labelOf(f.label, layer)}
            </button>
            {f.hint && <small className="muted">{f.hint}</small>}
          </div>
        );
      case 'actions':
        return (
          <div key={i} className="schema-action">
            <div className="schema-buttons">
              {f.buttons.map((b, j) => (
                <button key={j} type="button" className={`mk-btn mk-btn--sm ${b.primary ? 'mk-btn--primary' : ''}`} onClick={() => update(b.patch(layer), { now: true })}>
                  {labelOf(b.label, layer)}
                </button>
              ))}
            </div>
            {f.hint && <small className="muted">{f.hint}</small>}
          </div>
        );
      case 'control': {
        const C = WIDGET_CONTROLS[f.name];
        return C ? <C key={i} layer={layer} update={update} stream={stream} /> : null;
      }
      case 'upload':
        return <UploadAppend key={i} field={f} layer={layer} update={update} user={user} />;
      default:
        return null;
    }
  };
  const out = [];
  let pair = [];
  const flush = () => {
    if (pair.length) out.push(<div className="grid-2" key={`g${out.length}`}>{pair}</div>);
    pair = [];
  };
  fields.forEach((f, i) => {
    const el = control(f, i);
    if (f.half) {
      pair.push(el);
      if (pair.length === 2) flush();
    } else {
      flush();
      out.push(el);
    }
  });
  flush();
  return (
    <>
      {WIDGETS[layer.type].desc && <p className="muted schema-desc">{WIDGETS[layer.type].desc}</p>}
      {out}
    </>
  );
}

// One layer drawn on its own (fluid, like its layer page) inside the focused panel.
function FocusPreview({ config, layer }) {
  const box = useRef(null);
  const [size, setSize] = useState({ w: 480, h: 300 });
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const fit = () => setSize({ w: Math.max(80, el.clientWidth), h: Math.max(80, el.clientHeight) });
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const s = Math.min(size.w / layer.w, size.h / layer.h);
  const w = Math.round(layer.w * s);
  const h = Math.round(layer.h * s);
  const stage = { ...config, canvas: { ...config.canvas, width: layer.w, height: layer.h }, layers: [{ ...layer, x: 0, y: 0, visible: true }] };
  return (
    <div ref={box} className="focus-stage">
      <div className="stage-frame" style={{ width: w, height: h }}>
        <OverlayStage config={stage} editor scale={s} />
      </div>
    </div>
  );
}

// This layer as its own overlay page, and its own focused panel in the studio.
function LayerLinks({ links }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="layer-links">
      <span className="muted">Layer page</span>
      <code title={links.byName}>{links.byName.replace(/^https?:\/\/[^/]+/, '')}</code>
      <button
        type="button"
        className="mk-btn mk-btn--sm"
        onClick={() =>
          navigator.clipboard?.writeText(links.byName).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1200);
          })
        }
      >
        {copied ? '✓' : 'Copy'}
      </button>
      <a className="mk-btn mk-btn--sm" href={links.byName} target="_blank" rel="noreferrer" title="Open this layer alone">
        ↗
      </a>
      {links.panel && (
        <a className="mk-btn mk-btn--sm" href={links.panel} title="Studio panel for just this layer (handy on a phone)">
          🎛 Panel
        </a>
      )}
    </div>
  );
}

function Inspector({ layer, update, user, canvas, stream, links }) {
  if (!layer)
    return (
      <div className="empty-inspector">
        <div className="mk-raised big-emoji">🎛️</div>
        <p>Select a layer on the canvas or in the list to edit it.</p>
      </div>
    );
  const anim = layer.anim || {};
  const setAnim = (patch) => update({ anim: { ...anim, ...patch } });
  const center = (axis) =>
    axis === 'x' ? update({ x: Math.round((canvas.width - layer.w) / 2) }) : update({ y: Math.round((canvas.height - layer.h) / 2) });
  return (
    <div className="inspector-scroll">
      <section className="panel-section">
        <h3>
          {typeInfo(layer.type).icon} {typeInfo(layer.type).label}
        </h3>
        <Field label="Layer name">
          <input className="mk-input" value={layer.name} onChange={(e) => update({ name: e.target.value })} />
        </Field>
        <Toggle label="Visible on stream" checked={layer.visible} onChange={(visible) => update({ visible })} />
        {links && <LayerLinks links={links} />}
      </section>

      <section className="panel-section">
        <h4>Content</h4>
        {layer.type === 'image' && <ImageInspector layer={layer} update={update} user={user} />}
        {layer.type === 'svg' && <SvgInspector layer={layer} update={update} />}
        {layer.type === 'text' && <TextInspector layer={layer} update={update} />}
        {layer.type === 'chat' && <ChatInspector layer={layer} update={update} />}
        {WIDGETS[layer.type] && <SchemaFields layer={layer} update={update} user={user} stream={stream} />}
      </section>

      <section className="panel-section">
        <h4>Position & size</h4>
        <div className="grid-2">
          <Num label="X" value={layer.x} onChange={(x) => update({ x })} />
          <Num label="Y" value={layer.y} onChange={(y) => update({ y })} />
          <Num label="Width" value={layer.w} onChange={(w) => update({ w: Math.max(20, w) })} min={20} />
          <Num label="Height" value={layer.h} onChange={(h) => update({ h: Math.max(20, h) })} min={20} />
        </div>
        <div className="btn-row">
          <button className="mk-btn mk-btn--sm" onClick={() => center('x')}>
            ↔ Center X
          </button>
          <button className="mk-btn mk-btn--sm" onClick={() => center('y')}>
            ↕ Center Y
          </button>
        </div>
        <Range label="Opacity" value={layer.opacity} min={0} max={1} step={0.05} onChange={(opacity) => update({ opacity })} format={(v) => `${Math.round(v * 100)}%`} />
        <Range label="Rotation" value={layer.rotation} min={-180} max={180} step={1} onChange={(rotation) => update({ rotation })} format={(v) => `${v}°`} />
        <Range label="Corner radius" value={layer.radius} min={0} max={200} step={1} onChange={(radius) => update({ radius })} format={(v) => `${v}px`} />
      </section>

      <section className="panel-section">
        <h4>Animation</h4>
        <Select label="Entrance" value={anim.enter} onChange={(enter) => setAnim({ enter })} options={ENTER_ANIMATIONS} />
        <div className="grid-2">
          <Num label="Duration (s)" value={anim.duration} step={0.1} min={0} onChange={(duration) => setAnim({ duration })} />
          <Num label="Delay (s)" value={anim.delay} step={0.1} min={0} onChange={(delay) => setAnim({ delay })} />
        </div>
        <Select label="Loop" value={anim.loop} onChange={(loop) => setAnim({ loop })} options={LOOP_ANIMATIONS} />
        <Num label="Loop speed (s per cycle)" value={anim.loopDuration} step={0.1} min={0.2} onChange={(loopDuration) => setAnim({ loopDuration })} />
      </section>
    </div>
  );
}
// Number box that commits on Enter/blur (clamped), so typing "1920" never fights the clamp mid-way.
function SizeInput({ label, value, max, onCommit }) {
  const [draft, setDraft] = useState(String(value));
  const [shown, setShown] = useState(value);
  if (shown !== value) {
    // value changed elsewhere (preset, swap, reload): show it
    setShown(value);
    setDraft(String(value));
  }
  const commit = () => {
    const n = Math.round(Number(draft));
    const next = draft.trim() !== '' && Number.isFinite(n) ? Math.min(max, Math.max(CANVAS_MIN, n)) : value;
    setDraft(String(next));
    if (next !== value) onCommit(next);
  };
  return (
    <Field label={label}>
      <input
        className="mk-input"
        type="number"
        inputMode="numeric"
        min={CANVAS_MIN}
        max={max}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      />
    </Field>
  );
}

// Canvas: a preset or a custom width × height, plus how the OBS preview fills its screen.
function CanvasSettings({ canvas, onChange }) {
  const key = `${canvas.width}x${canvas.height}`;
  const isPreset = CANVAS_PRESETS.some(([w, h]) => `${w}x${h}` === key);
  const [customPicked, setCustomPicked] = useState(false);
  const custom = customPicked || !isPreset;
  const fit = canvas.mode || 'stretch';
  // Typing a size that happens to match a preset keeps the custom inputs open.
  const setCustom = (patch) => {
    setCustomPicked(true);
    onChange(patch);
  };
  return (
    <>
      <select
        className="mk-input"
        value={custom ? 'custom' : key}
        onChange={(e) => {
          if (e.target.value === 'custom') return setCustomPicked(true);
          setCustomPicked(false);
          const [width, height] = e.target.value.split('x').map(Number);
          onChange({ width, height });
        }}
      >
        {CANVAS_PRESETS.map(([w, h, label]) => (
          <option key={label} value={`${w}x${h}`}>
            {label} ({w}×{h})
          </option>
        ))}
        <option value="custom">Custom size…</option>
      </select>
      {custom && (
        <div className="canvas-custom">
          <SizeInput label="Width" value={canvas.width} max={canvasMaxFor(canvas.height)} onCommit={(width) => setCustom({ width })} />
          <button
            type="button"
            className="mk-btn mk-btn--sm canvas-swap"
            title="Swap width and height"
            aria-label="Swap width and height"
            onClick={() => setCustom({ width: canvas.height, height: canvas.width })}
          >
            ⇄
          </button>
          <SizeInput label="Height" value={canvas.height} max={canvasMaxFor(canvas.width)} onCommit={(height) => setCustom({ height })} />
        </div>
      )}
      {custom && <small className="muted">Up to 4K: 3840×2160 landscape or 2160×3840 portrait.</small>}
      <Select label="On stream (Camo, OBS, apps), the overlay should" value={fit} onChange={(mode) => onChange({ mode })} options={FIT_MODES} />
      <small className="muted">
        {fit === 'stretch'
          ? `Fills any web view edge to edge. In Camo use "Fill canvas"; in OBS set the Browser Source to ${canvas.width}×${canvas.height} (or any size).`
          : `Set the web view / Browser Source to ${canvas.width}×${canvas.height} so nothing is letterboxed or cropped.`}
      </small>
    </>
  );
}

const streamHint = (video) =>
  !video
    ? 'Chat, alerts, goals, stats, polls and the emoji wall follow this stream.'
    : parseYouTubeId(video)
      ? `✅ Video ID ${parseYouTubeId(video)} · used by every live widget`
      : '⚠️ Could not find a video ID';

/* ---------- main admin ---------- */
export default function Admin({ user, onLogout, theme }) {
  const [config, setConfig] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [saveState, setSaveState] = useState('saved');
  const [saveError, setSaveError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [copied, setCopied] = useState(false);
  const [scale, setScale] = useState(0.4);
  const [addGroup, setAddGroup] = useState(GROUPS[0]);
  const stageWrap = useRef(null);
  const dirty = useRef(false);
  const saveTimer = useRef(null);
  const latest = useRef(null);

  const previewUrl = `${window.location.origin}/${user}/preview`;
  // /admin?layer=… · ?component=… · ?l=…: a focused panel for just those layers (see lib/layer-view.js).
  const { search } = useLocation();
  const focus = useMemo(() => parseSelection(search), [search]);

  // The style saved with the overlay wins over this device's last choice (it follows you around).
  const setTheme = theme?.set;

  useEffect(() => {
    let cancelled = false;
    api.loadMine().then(
      // Never let a late load response clobber edits made since.
      (d) => {
        if (cancelled) return;
        setConfig((prev) => prev ?? d.config);
        if (d.config?.ui) setTheme?.(d.config.ui);
      },
      (e) => !cancelled && (e.status === 401 ? onLogout() : setLoadError(e.message)),
    );
    return () => {
      cancelled = true;
    };
  }, [onLogout, setTheme]);

  const save = useCallback(async () => {
    clearTimeout(saveTimer.current);
    if (!latest.current) return;
    dirty.current = false;
    setSaveState('saving');
    try {
      await api.saveMine(latest.current);
      if (!dirty.current) setSaveState('saved');
      setSaveError('');
    } catch (e) {
      if (e.status === 401) return onLogout();
      dirty.current = true;
      setSaveState('error');
      setSaveError(e.message);
    }
  }, [onLogout]);

  // Apply a change locally and schedule a debounced save ({ now: true }: studio buttons such as
  // "Pick winner" or "+1" save at once so the stream updates quickly).
  const change = useCallback(
    (fn, opts) => {
      setConfig((prev) => {
        const next = fn(prev);
        latest.current = next;
        return next;
      });
      dirty.current = true;
      setSaveState('dirty');
      clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(save, opts?.now ? 50 : SAVE_DEBOUNCE_MS);
    },
    [save],
  );

  const pickStyle = (ui) => change((c) => ({ ...c, ui }));

  const updateLayer = useCallback(
    (id, patch, opts) => change((c) => ({ ...c, layers: c.layers.map((l) => (l.id === id ? { ...l, ...patch } : l)) }), opts),
    [change],
  );

  const addLayer = (type) => {
    const layer = createAnyLayer(type, config.canvas, config.layers.filter((l) => l.type === type).length);
    change((c) => ({ ...c, layers: [...c.layers, layer] }));
    setSelectedId(layer.id);
  };
  const removeLayer = (id) => {
    change((c) => ({ ...c, layers: c.layers.filter((l) => l.id !== id) }));
    if (selectedId === id) setSelectedId(null);
  };
  const duplicateLayer = (id) => {
    const src = config.layers.find((l) => l.id === id);
    const copy = { ...structuredClone(src), id: Math.random().toString(36).slice(2, 10), name: `${src.name} copy`, x: src.x + 30, y: src.y + 30 };
    change((c) => {
      const i = c.layers.findIndex((l) => l.id === id);
      const layers = [...c.layers];
      layers.splice(i + 1, 0, copy);
      return { ...c, layers };
    });
    setSelectedId(copy.id);
  };
  const moveLayer = (id, dir) =>
    change((c) => {
      const i = c.layers.findIndex((l) => l.id === id);
      const j = i + dir;
      if (j < 0 || j >= c.layers.length) return c;
      const layers = [...c.layers];
      [layers[i], layers[j]] = [layers[j], layers[i]];
      return { ...c, layers };
    });

  // Fit the stage into the available space.
  useLayoutEffect(() => {
    if (!config || !stageWrap.current) return undefined;
    const el = stageWrap.current;
    const fit = () => {
      const pad = 32;
      // Leave room for the hint line under the canvas so neither gets cropped by the panel.
      const hint = el.querySelector('.stage-hint');
      const hintH = hint && hint.offsetParent ? hint.offsetHeight + 14 : 0;
      setScale(Math.min((el.clientWidth - pad) / config.canvas.width, (el.clientHeight - pad - hintH) / config.canvas.height));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [config?.canvas.width, config?.canvas.height, !!config]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keyboard: arrows nudge, Delete removes, Ctrl/Cmd+S saves now.
  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 's') {
        e.preventDefault();
        save();
        return;
      }
      const tag = document.activeElement?.tagName;
      if (!selectedId || ['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) return;
      const step = e.shiftKey ? 10 : 1;
      const delta = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
      if (delta) {
        e.preventDefault();
        change((c) => ({
          ...c,
          layers: c.layers.map((l) => (l.id === selectedId ? { ...l, x: l.x + delta[0], y: l.y + delta[1] } : l)),
        }));
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        removeLayer(selectedId);
      } else if (e.key === 'Escape') setSelectedId(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  useEffect(() => {
    const warn = (e) => {
      if (dirty.current) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  const copyUrl = async () => {
    await navigator.clipboard.writeText(previewUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  if (loadError)
    return (
      <div className="login-wrap">
        <div className="mk-surface login-card">
          <h2>Couldn’t load your overlay</h2>
          <p className="muted">{loadError}</p>
          <button className="mk-btn mk-btn--primary" onClick={() => window.location.reload()}>
            Retry
          </button>
        </div>
      </div>
    );
  if (!config) return <div className="loading">Loading your overlay…</div>;

  const statusText = { saved: 'All changes saved', dirty: 'Unsaved changes…', saving: 'Saving…', error: `Save failed: ${saveError}` }[saveState];

  const matches = focus.active ? selectLayers(config.layers, focus) : null;
  const activeId = matches && !matches.some((l) => l.id === selectedId) ? matches[0]?.id : selectedId;
  const selected = config.layers.find((l) => l.id === activeId);
  const selectedLinks = selected ? layerLinks(previewUrl, selected, config.layers.indexOf(selected), config.layers) : null;
  const inspectorProps = {
    layer: selected,
    update: (patch, opts) => updateLayer(selected.id, patch, opts),
    user,
    canvas: config.canvas,
    stream: config.stream,
    // Inside the focused panel the "Panel" button would only link back to itself.
    links: selectedLinks && (matches ? { ...selectedLinks, panel: null } : selectedLinks),
  };

  if (matches)
    return (
      <div className="admin admin-focus">
        <header className="topbar mk-surface" data-glass>
          <GlassSurface />
          <div className="brand">
            <Logo size={36} />
            <div>
              <strong>Layer panel</strong>
              <span className="muted">{matches.length ? matches.map((l) => l.name).join(', ') : 'No matching layer'}</span>
            </div>
          </div>
          <div className="topbar-right">
            <span className={`save-status ${saveState}`}>
              <span className="dot" /> {statusText}
            </span>
            {saveState === 'error' && (
              <button className="mk-btn mk-btn--sm" onClick={save}>
                Retry
              </button>
            )}
            <StylePicker theme={theme} onPick={pickStyle} label={false} />
            <a className="mk-btn mk-btn--sm" href={`/${user}/preview/settings`} target="_blank" rel="noreferrer">
              Layers & links
            </a>
            <a className="mk-btn mk-btn--sm mk-btn--primary" href="/admin">
              Full studio
            </a>
          </div>
        </header>
        {!matches.length ? (
          <section className="panel mk-surface focus-empty" data-glass>
            <GlassSurface />
            <p>
              No layer matches <code>{search}</code>. Layers are listed on the <a href={`/${user}/preview/settings`}>Layers & links</a> page.
            </p>
          </section>
        ) : (
          <>
            {matches.length > 1 && (
              <nav className="focus-tabs">
                {matches.map((l) => (
                  <button key={l.id} className={`mk-tab add-tab ${l.id === activeId ? 'is-active' : ''}`} onClick={() => setSelectedId(l.id)}>
                    {typeInfo(l.type).icon} {l.name}
                  </button>
                ))}
              </nav>
            )}
            <div className="focus-grid">
              <section className="panel mk-surface focus-preview" data-glass>
                <GlassSurface />
                <h3>
                  {typeInfo(selected.type).icon} {selected.name} <span className="muted">· {componentName(selected.type)}</span>
                </h3>
                <FocusPreview config={config} layer={selected} />
                <p className="muted focus-note">Studio preview with sample data. Buttons here update the stream within a few seconds.</p>
              </section>
              <aside className="panel inspector mk-surface" data-glass>
                <GlassSurface />
                <Inspector {...inspectorProps} />
              </aside>
            </div>
          </>
        )}
      </div>
    );

  return (
    <div className="admin">
      {/* Panels are WebGL liquid glass (GlassScene in AdminRoot); controls inside stay clay */}
      <header className="topbar mk-surface" data-glass>
        <GlassSurface />
        <div className="brand">
          <Logo size={40} />
          <div>
            <strong>Stream Preview</strong>
            <span className="muted">Overlay studio</span>
          </div>
        </div>
        <div className="url-pill mk-inset" title={previewUrl}>
          <span className="dot live" />
          <code>{previewUrl}</code>
          <button className="mk-btn mk-btn--sm" onClick={copyUrl}>
            {copied ? '✓ Copied' : 'Copy'}
          </button>
          <a className="mk-btn mk-btn--sm mk-btn--primary" href={previewUrl} target="_blank" rel="noreferrer">
            Open ↗
          </a>
        </div>
        <div className="topbar-right">
          <span className={`save-status ${saveState}`}>
            <span className="dot" /> {statusText}
          </span>
          {saveState === 'error' && (
            <button className="mk-btn mk-btn--sm" onClick={save}>
              Retry
            </button>
          )}
          <StylePicker theme={theme} onPick={pickStyle} />
          <a className="mk-btn mk-btn--sm" href={`/${user}/preview/settings`} target="_blank" rel="noreferrer" title="Every layer with its link, size and settings">
            Layers & links
          </a>
          <span className="user-chip mk-raised">👤 {user}</span>
          <button className="mk-btn mk-btn--sm" onClick={onLogout}>
            Log out
          </button>
        </div>
      </header>

      <aside className="panel layers-panel mk-surface" data-glass>
        <GlassSurface />
        <section className="panel-section">
          <h3>Add layer</h3>
          {/* Widgets are grouped in tabs so 18 types fit the panel */}
          <div className="mk-tabs add-tabs" role="tablist">
            {GROUPS.map((g) => (
              <button key={g} role="tab" aria-selected={addGroup === g} className={`mk-tab add-tab ${addGroup === g ? 'is-active' : ''}`} onClick={() => setAddGroup(g)}>
                {g}
              </button>
            ))}
          </div>
          <div className="add-grid">
            {Object.entries(ALL_TYPES)
              .filter(([, t]) => t.group === addGroup)
              .map(([type, t]) => (
                <button key={type} className="mk-tile" onClick={() => addLayer(type)} title={t.desc}>
                  <span className="tile-icon">{t.icon}</span>
                  {t.label}
                </button>
              ))}
          </div>
        </section>
        <section className="panel-section grow">
          <h3>Layers</h3>
          {!config.layers.length && <p className="muted">No layers yet — add one above.</p>}
          <ul className="layer-list">
            {[...config.layers].reverse().map((l) => (
              <li key={l.id} className={`layer-item mk-card ${l.id === selectedId ? 'active' : ''}`} onClick={() => setSelectedId(l.id)}>
                <button
                  className={`eye ${l.visible ? '' : 'off'}`}
                  title={l.visible ? 'Hide' : 'Show'}
                  onClick={(e) => {
                    e.stopPropagation();
                    updateLayer(l.id, { visible: !l.visible });
                  }}
                >
                  {l.visible ? '👁' : '🚫'}
                </button>
                <span className="layer-icon">{typeInfo(l.type).icon}</span>
                <span className="layer-name">{l.name}</span>
                <span className="layer-actions" onClick={(e) => e.stopPropagation()}>
                  <button title="Bring forward" onClick={() => moveLayer(l.id, 1)}>
                    ▲
                  </button>
                  <button title="Send backward" onClick={() => moveLayer(l.id, -1)}>
                    ▼
                  </button>
                  <button title="Duplicate" onClick={() => duplicateLayer(l.id)}>
                    ⧉
                  </button>
                  <button title="Delete" className="danger" onClick={() => removeLayer(l.id)}>
                    ✕
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </section>
        <section className="panel-section">
          <h3>YouTube stream</h3>
          <Field label="Live video URL" hint={streamHint(config.stream?.video)}>
            <input
              className="mk-input"
              value={config.stream?.video || ''}
              placeholder="https://youtube.com/live/…"
              onChange={(e) => change((c) => ({ ...c, stream: { ...c.stream, video: e.target.value } }))}
            />
          </Field>
        </section>
        <section className="panel-section">
          <h3>Canvas</h3>
          <CanvasSettings canvas={config.canvas} onChange={(patch) => change((c) => ({ ...c, canvas: { ...c.canvas, ...patch } }))} />
        </section>
      </aside>

      <main className="stage-area mk-surface" data-glass ref={stageWrap}>
        <GlassSurface />
        <div className="stage-frame" style={{ width: config.canvas.width * scale, height: config.canvas.height * scale }}>
          <OverlayStage config={config} editor scale={scale} selectedId={selectedId} onSelect={setSelectedId} onLayerChange={updateLayer} />
        </div>
        <div className="stage-hint muted">Drag to move · corners to resize (Shift = keep ratio) · arrows nudge · Del removes · ⌘/Ctrl+S saves</div>
      </main>

      <aside className="panel inspector mk-surface" data-glass>
        <GlassSurface />
        <Inspector {...inspectorProps} />
      </aside>
    </div>
  );
}
