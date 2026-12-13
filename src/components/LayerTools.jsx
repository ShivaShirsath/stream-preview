// Studio tools for one layer: arrange (align, fill, move by N px, flip, lock), box & clipping,
// inner-element styling, custom CSS, stack order; plus the import / export dialog.
import { useEffect, useRef, useState } from 'react';
import { Dialog } from '@shivashirsath/morphkit/react';
import { FONTS } from '../lib/layers';
import {
  ALIGN_SPOTS,
  EXT,
  FILE_TYPES,
  MIME,
  alignAxis,
  alignTo,
  download,
  exportDoc,
  fillTo,
  fitContent,
  pinSpot,
  normalizeImport,
  parseText,
  scaleBy,
  scanParts,
  serialize,
} from '../lib/layer-ops';
import { typeInfo } from '../lib/widgets';
import { Field, Num, Range, Select, Toggle } from './FormControls';

/* ---------- helpers ---------- */

// Collapsible inspector section (open state is remembered per title on this device).
export function Section({ title, children, defaultOpen = true, extra }) {
  const key = `sp:sec:${title}`;
  const [open, setOpen] = useState(() => {
    const v = localStorage.getItem(key);
    return v == null ? defaultOpen : v === '1';
  });
  return (
    <details
      className="panel-section insp-section"
      open={open}
      onToggle={(e) => {
        setOpen(e.currentTarget.open);
        localStorage.setItem(key, e.currentTarget.open ? '1' : '0');
      }}
    >
      <summary>
        <h4>{title}</h4>
        {extra}
      </summary>
      <div className="insp-body">{children}</div>
    </details>
  );
}

const hexOf = (c, fallback) => {
  if (/^#[0-9a-f]{6}$/i.test(c || '')) return c;
  const m = String(c || '').match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
  return m ? `#${[m[1], m[2], m[3]].map((n) => Number(n).toString(16).padStart(2, '0')).join('')}` : fallback;
};
const alphaOf = (c) => {
  const m = String(c || '').match(/rgba\([^)]*,\s*([\d.]+)\)/i);
  return m ? Number(m[1]) : 1;
};
const rgba = (hex, a) => {
  const n = parseInt(hex.slice(1), 16);
  return a >= 1 ? hex : `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};

// Optional colour: a switch, then a colour well and an opacity slider.
function ColorOpt({ label, value, onChange, fallback = '#0f0a28', alpha = true }) {
  const on = !!value;
  const hex = hexOf(value, fallback);
  const a = alphaOf(value);
  return (
    <div className="color-opt">
      <Toggle label={label} checked={on} onChange={(v) => onChange(v ? rgba(fallback, alpha ? 0.6 : 1) : '')} />
      {on && (
        <div className="color-opt-row">
          <input className="mk-input mk-input--color" type="color" value={hex} onChange={(e) => onChange(rgba(e.target.value, a))} />
          {alpha && (
            <input
              className="mk-range"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={a}
              title={`Opacity ${Math.round(a * 100)}%`}
              onChange={(e) => onChange(rgba(hex, Number(e.target.value)))}
            />
          )}
          {alpha && <span className="muted color-opt-pct">{Math.round(a * 100)}%</span>}
        </div>
      )}
    </div>
  );
}

// Number box with a small label, for tight rows (edges, sizes).
function MiniNum({ label, value, onChange, min, title }) {
  return (
    <label className="mini-num" title={title}>
      <span>{label}</span>
      <input className="mk-input" type="number" value={Number.isFinite(value) ? value : 0} min={min} onChange={(e) => onChange(e.target.value === '' ? 0 : Number(e.target.value))} />
    </label>
  );
}

// An edge or size that may be "auto" (not pinned / sized to content). Auto shows as a placeholder;
// typing a number pins it.
function AutoNum({ label, value, auto, hint, onChange, min, title }) {
  return (
    <label className={`mini-num ${auto ? 'is-auto' : ''}`} title={title}>
      <span>{label}</span>
      <input
        className="mk-input"
        type="number"
        min={min}
        value={auto ? '' : Number.isFinite(value) ? value : 0}
        placeholder={auto ? (hint != null ? `auto · ${hint}` : 'auto') : ''}
        onChange={(e) => e.target.value !== '' && onChange(Number(e.target.value))}
      />
    </label>
  );
}

// Small segmented control.
function Seg({ label, value, options, onChange }) {
  return (
    <div className="seg-row">
      <span className="seg-label">{label}</span>
      <div className="mk-tabs seg" role="group" aria-label={label}>
        {options.map(([v, text, title]) => (
          <button key={v} type="button" className={`mk-tab ${value === v ? 'is-active' : ''}`} aria-pressed={value === v} title={title || text} onClick={() => onChange(v)}>
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

/* ---------- arrange ---------- */

export function ArrangeSection({ layer, update, canvas, step, setStep, margin, setMargin }) {
  const [keepRatio, setKeepRatio] = useState(false);
  const W = canvas.width;
  const H = canvas.height;
  const ax = layer.ax || 'left';
  const ay = layer.ay || 'top';
  const fitW = layer.sw === 'fit' && ax !== 'fill';
  const fitH = layer.sh === 'fit' && ay !== 'fill';
  const ratio = layer.w / layer.h || 1;
  const spot = pinSpot(layer);
  const move = (dx, dy) => update({ x: layer.x + dx * step, y: layer.y + dy * step });
  const right = W - layer.x - layer.w;
  const bottom = H - layer.y - layer.h;
  const cx = Math.round(layer.x + layer.w / 2 - W / 2);
  const cy = Math.round(layer.y + layer.h / 2 - H / 2);

  // Edges: typing a number pins that edge (on a filled axis it moves just that edge).
  const setLeft = (v) => update(ax === 'fill' ? { x: v, w: Math.max(20, layer.x + layer.w - v) } : { ax: 'left', x: v });
  const setRight = (v) => update(ax === 'fill' ? { w: Math.max(20, W - layer.x - v) } : { ax: 'right', x: W - layer.w - v });
  const setTop = (v) => update(ay === 'fill' ? { y: v, h: Math.max(20, layer.y + layer.h - v) } : { ay: 'top', y: v });
  const setBottom = (v) => update(ay === 'fill' ? { h: Math.max(20, H - layer.y - v) } : { ay: 'bottom', y: H - layer.h - v });
  // Sizes: typing a number makes the axis fixed (pins keep their edge, see keepPins).
  const setW = (w) => {
    w = Math.max(20, Math.round(w));
    update(keepRatio && !fitH ? { w, h: Math.max(20, Math.round(w / ratio)), sw: 'fixed' } : { w, sw: 'fixed' });
  };
  const setH = (h) => {
    h = Math.max(20, Math.round(h));
    update(keepRatio && !fitW ? { h, w: Math.max(20, Math.round(h * ratio)), sh: 'fixed' } : { h, sh: 'fixed' });
  };
  // Pin changes keep the layer where it is; only which edge stays put changes.
  const pinX = (v) => update(v === ax ? {} : { ax: v });
  const pinY = (v) => update(v === ay ? {} : { ay: v });
  const sizeX = (v) => update(v === 'fill' ? fillTo(canvas, 'width', margin) : { sw: v, ...(ax === 'fill' ? { ax: 'left' } : {}) });
  const sizeY = (v) => update(v === 'fill' ? fillTo(canvas, 'height', margin) : { sh: v, ...(ay === 'fill' ? { ay: 'top' } : {}) });
  // Pull the layer fully inside the canvas (shrinking it if it is bigger than the canvas).
  const contain = () => {
    const w = Math.min(layer.w, W);
    const h = Math.min(layer.h, H);
    update({ w, h, x: Math.min(Math.max(0, layer.x), W - w), y: Math.min(Math.max(0, layer.y), H - h) });
  };
  return (
    <Section title="Position & size">
      <div className="arrange">
        <div>
          <small className="arrange-label">Align & pin to screen</small>
          <div className="align-grid" role="group" aria-label="Align to screen">
            {ALIGN_SPOTS.map(([key, label, icon]) => (
              <button
                key={key}
                type="button"
                className={`mk-btn mk-btn--sm ${spot === key ? 'is-pinned' : ''}`}
                aria-pressed={spot === key}
                title={`${label}${margin ? ` (${margin}px margin)` : ''}: moves the layer there and pins those edges`}
                aria-label={label}
                onClick={() => update(alignTo(layer, canvas, key, margin))}
              >
                {icon}
              </button>
            ))}
          </div>
        </div>
        <div>
          <small className="arrange-label">Move by {step}px</small>
          <div className="move-pad" role="group" aria-label="Move">
            <button type="button" className="mk-btn mk-btn--sm mp-up" title={`Up ${step}px`} onClick={() => move(0, -1)}>
              ▲
            </button>
            <button type="button" className="mk-btn mk-btn--sm mp-left" title={`Left ${step}px`} onClick={() => move(-1, 0)}>
              ◀
            </button>
            <input
              className="mk-input mp-step"
              type="number"
              min={1}
              value={step}
              title="Move step in pixels (also Shift + arrow keys)"
              aria-label="Move step in pixels"
              onChange={(e) => setStep(Math.max(1, Math.round(Number(e.target.value) || 1)))}
            />
            <button type="button" className="mk-btn mk-btn--sm mp-right" title={`Right ${step}px`} onClick={() => move(1, 0)}>
              ▶
            </button>
            <button type="button" className="mk-btn mk-btn--sm mp-down" title={`Down ${step}px`} onClick={() => move(0, 1)}>
              ▼
            </button>
          </div>
        </div>
      </div>
      <div className="arrange-row">
        <MiniNum label="Margin" value={margin} min={0} onChange={(m) => setMargin(Math.max(0, m))} title="Gap from the screen edge used by Align and Fill" />
        <div className="btn-row tight">
          <button type="button" className="mk-btn mk-btn--sm" title="Center horizontally and pin to the center" onClick={() => update(alignAxis(layer, canvas, 'x', 'center'))}>
            ↔ Center X
          </button>
          <button type="button" className="mk-btn mk-btn--sm" title="Center vertically and pin to the middle" onClick={() => update(alignAxis(layer, canvas, 'y', 'middle'))}>
            ↕ Center Y
          </button>
        </div>
      </div>

      <div className="pins">
        <Seg
          label="Pin X"
          value={ax === 'fill' ? '' : ax}
          onChange={pinX}
          options={[
            ['left', '⇤ Left', 'Keep the left gap; right is auto'],
            ['center', '↔ Center', 'Stay centred; left and right are auto'],
            ['right', 'Right ⇥', 'Keep the right gap; left is auto'],
          ]}
        />
        <Seg
          label="Width"
          value={ax === 'fill' ? 'fill' : fitW ? 'fit' : 'fixed'}
          onChange={sizeX}
          options={[
            ['fixed', 'Fixed', 'Width in pixels'],
            ['fit', 'Fit content', 'As wide as the content'],
            ['fill', 'Fill', 'Stretch between the left and right edges (minus the margin)'],
          ]}
        />
        <Seg
          label="Pin Y"
          value={ay === 'fill' ? '' : ay}
          onChange={pinY}
          options={[
            ['top', '⤒ Top', 'Keep the top gap; bottom is auto'],
            ['middle', '↕ Middle', 'Stay centred; top and bottom are auto'],
            ['bottom', 'Bottom ⤓', 'Keep the bottom gap; top is auto'],
          ]}
        />
        <Seg
          label="Height"
          value={ay === 'fill' ? 'fill' : fitH ? 'fit' : 'fixed'}
          onChange={sizeY}
          options={[
            ['fixed', 'Fixed', 'Height in pixels'],
            ['fit', 'Fit content', 'As tall as the content'],
            ['fill', 'Fill', 'Stretch between the top and bottom edges (minus the margin)'],
          ]}
        />
      </div>

      <div className="btn-grid-4">
        <button type="button" className="mk-btn mk-btn--sm" title="Size to the content (width and height)" onClick={() => update(fitContent(layer))}>
          ⤡ Fit content
        </button>
        <button type="button" className="mk-btn mk-btn--sm" title="Full screen width" onClick={() => update(fillTo(canvas, 'width', margin))}>
          ⟷ Fill width
        </button>
        <button type="button" className="mk-btn mk-btn--sm" title="Full screen height" onClick={() => update(fillTo(canvas, 'height', margin))}>
          ↕ Fill height
        </button>
        <button type="button" className="mk-btn mk-btn--sm" title="Cover the whole window / screen" onClick={() => update(fillTo(canvas, 'both', margin))}>
          ⛶ Fill window
        </button>
      </div>
      <div className="btn-grid-3">
        <button type="button" className="mk-btn mk-btn--sm" title="Shrink by 10% around the centre" onClick={() => update({ ...scaleBy(layer, 0.9), sw: 'fixed', sh: 'fixed' })}>
          − 10%
        </button>
        <button type="button" className="mk-btn mk-btn--sm" title="Grow by 10% around the centre" onClick={() => update({ ...scaleBy(layer, 1.1), sw: 'fixed', sh: 'fixed' })}>
          + 10%
        </button>
        <button type="button" className="mk-btn mk-btn--sm" title="Move and shrink so the layer is fully on screen" onClick={contain}>
          ⊡ Keep inside
        </button>
      </div>

      <div className="grid-4">
        <AutoNum label="Left" value={layer.x} auto={ax === 'right' || ax === 'center'} hint={fitW ? null : layer.x} onChange={setLeft} title="Gap from the left edge" />
        <AutoNum label="Right" value={right} auto={ax === 'left' || ax === 'center'} hint={fitW ? null : right} onChange={setRight} title="Gap from the right edge" />
        <AutoNum label="Top" value={layer.y} auto={ay === 'bottom' || ay === 'middle'} hint={fitH ? null : layer.y} onChange={setTop} title="Gap from the top edge" />
        <AutoNum label="Bottom" value={bottom} auto={ay === 'top' || ay === 'middle'} hint={fitH ? null : bottom} onChange={setBottom} title="Gap from the bottom edge" />
        {ax === 'center' && <MiniNum label="Offset from center X" value={cx} onChange={(v) => update({ x: Math.round(W / 2 + v - layer.w / 2) })} />}
        {ay === 'middle' && <MiniNum label="Offset from center Y" value={cy} onChange={(v) => update({ y: Math.round(H / 2 + v - layer.h / 2) })} />}
        <AutoNum label="Width" value={layer.w} auto={fitW} min={20} onChange={setW} title={ax === 'fill' ? 'Typing a width stops filling and pins the left edge' : 'Width in pixels'} />
        <AutoNum label="Height" value={layer.h} auto={fitH} min={20} onChange={setH} title={ay === 'fill' ? 'Typing a height stops filling and pins the top edge' : 'Height in pixels'} />
      </div>
      <div className="toggle-row">
        <Toggle label="Keep ratio" checked={keepRatio} onChange={setKeepRatio} />
        <Toggle label="Lock" checked={layer.locked} onChange={(locked) => update({ locked })} />
      </div>
      <div className="toggle-row">
        <Toggle label="Flip ⇋" checked={layer.flipX} onChange={(flipX) => update({ flipX })} />
        <Toggle label="Flip ⇵" checked={layer.flipY} onChange={(flipY) => update({ flipY })} />
      </div>
      <Range label="Rotation" value={layer.rotation || 0} min={-180} max={180} step={1} onChange={(rotation) => update({ rotation })} format={(v) => `${v}°`} />
      <div className="btn-row tight">
        {[0, 90, 180, -90].map((r) => (
          <button key={r} type="button" className="mk-btn mk-btn--sm" onClick={() => update({ rotation: r })}>
            {r}°
          </button>
        ))}
      </div>
    </Section>
  );
}

// Bring to front / forward / backward / send to back, plus duplicate and delete.
export function OrderButtons({ actions, index, count }) {
  return (
    <div className="order-row">
      <button type="button" className="mk-btn mk-btn--sm" title="Bring to front" disabled={index === count - 1} onClick={() => actions.reorder('front')}>
        ⤒ Front
      </button>
      <button type="button" className="mk-btn mk-btn--sm" title="Bring forward" disabled={index === count - 1} onClick={() => actions.reorder(1)}>
        ▲
      </button>
      <button type="button" className="mk-btn mk-btn--sm" title="Send backward" disabled={index === 0} onClick={() => actions.reorder(-1)}>
        ▼
      </button>
      <button type="button" className="mk-btn mk-btn--sm" title="Send to back" disabled={index === 0} onClick={() => actions.reorder('back')}>
        ⤓ Back
      </button>
      <button type="button" className="mk-btn mk-btn--sm" title="Duplicate (⌘/Ctrl+D)" onClick={actions.duplicate}>
        ⧉
      </button>
      <button type="button" className="mk-btn mk-btn--sm danger-btn" title="Delete (Del)" onClick={actions.remove}>
        ✕
      </button>
    </div>
  );
}

/* ---------- box & clipping ---------- */

const BLENDS = ['normal', 'multiply', 'screen', 'overlay', 'darken', 'lighten', 'color-dodge', 'difference', 'luminosity'];

export function BoxSection({ layer, update }) {
  const box = layer.box || {};
  const setBox = (patch) => update({ box: { ...box, ...patch } });
  return (
    <Section title="Box & clipping">
      <Toggle label="Clip content (overflow hidden)" checked={layer.overflow === 'hidden'} onChange={(on) => update({ overflow: on ? 'hidden' : undefined })} />
      <small className="muted">Cuts off anything that spills outside the layer box, e.g. long chat, big text or zoomed media.</small>
      <Range label="Opacity" value={layer.opacity ?? 1} min={0} max={1} step={0.05} onChange={(opacity) => update({ opacity })} format={(v) => `${Math.round(v * 100)}%`} />
      <Range label="Corner radius" value={layer.radius || 0} min={0} max={400} step={1} onChange={(radius) => update({ radius })} format={(v) => `${v}px`} />
      <ColorOpt label="Background" value={box.bg} onChange={(bg) => setBox({ bg })} />
      <div className="grid-2">
        <Num label="Border (px)" value={box.borderWidth || 0} min={0} onChange={(borderWidth) => setBox({ borderWidth: Math.max(0, borderWidth) })} />
        <Num label="Padding (px)" value={box.padding || 0} min={0} onChange={(padding) => setBox({ padding: Math.max(0, padding) })} />
      </div>
      {!!box.borderWidth && (
        <div className="grid-2">
          <Field label="Border colour">
            <input className="mk-input mk-input--color" type="color" value={hexOf(box.borderColor, '#ffffff')} onChange={(e) => setBox({ borderColor: e.target.value })} />
          </Field>
          <Select
            label="Border style"
            value={box.borderStyle || 'solid'}
            onChange={(borderStyle) => setBox({ borderStyle })}
            options={['solid', 'dashed', 'dotted', 'double'].map((v) => [v, v[0].toUpperCase() + v.slice(1)])}
          />
        </div>
      )}
      <div className="grid-2">
        <Select
          label="Shadow"
          value={box.shadow || ''}
          onChange={(shadow) => setBox({ shadow })}
          options={[
            ['', 'None'],
            ['soft', 'Soft'],
            ['strong', 'Strong'],
            ['glow', 'Glow'],
            ['outline', 'White outline'],
          ]}
        />
        <Select label="Blend" value={layer.blend || 'normal'} onChange={(blend) => update({ blend })} options={BLENDS.map((b) => [b, b[0].toUpperCase() + b.slice(1).replace('-', ' ')])} />
      </div>
      <Range label="Backdrop blur" value={box.blur || 0} min={0} max={40} step={1} onChange={(blur) => setBox({ blur })} format={(v) => `${v}px`} />
    </Section>
  );
}

/* ---------- inner elements ---------- */

const PART_KEYS = ['hidden', 'color', 'bg', 'fontScale', 'weight', 'font', 'opacity', 'radius', 'padding', 'upper', 'align'];
const isSet = (p) => p && PART_KEYS.some((k) => p[k] !== undefined && p[k] !== '' && p[k] !== false && !(k === 'fontScale' && p[k] === 1) && !(k === 'opacity' && p[k] === 1));

// Finds the layer on the studio canvas and lists its inner elements (by class), live.
function useParts(layerId) {
  const [parts, setParts] = useState([]);
  useEffect(() => {
    let raf = 0;
    let key = '';
    let obs;
    const scan = () => {
      raf = 0;
      const el = document.querySelector(`.stage-editor [data-lid="${CSS.escape(layerId)}"]`);
      const list = scanParts(el);
      const k = list.map((p) => `${p.cls}:${p.count}`).join('|');
      if (k !== key) {
        key = k;
        setParts(list);
      }
      if (el && !obs) {
        obs = new MutationObserver(() => (raf ||= requestAnimationFrame(scan)));
        obs.observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
      }
    };
    // Widgets load lazily: look again shortly after the layer is picked.
    const t1 = setTimeout(scan, 0);
    const t2 = setTimeout(scan, 600);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      cancelAnimationFrame(raf);
      obs?.disconnect();
    };
  }, [layerId]);
  return parts;
}

// Outline the matching elements on the canvas while hovering a part.
const highlight = (layerId, cls, on) =>
  document.querySelectorAll(`.stage-editor [data-lid="${CSS.escape(layerId)}"] .${CSS.escape(cls)}`).forEach((n) => n.classList.toggle('part-highlight', on));

function PartEditor({ part, value, onChange }) {
  const p = value || {};
  const set = (patch) => onChange({ ...p, ...patch });
  return (
    <div className="part-editor">
      <Toggle label="Hide this element" checked={p.hidden} onChange={(hidden) => set({ hidden })} />
      {!p.hidden && (
        <>
          <ColorOpt label="Text colour" value={p.color} fallback="#ffffff" alpha={false} onChange={(color) => set({ color })} />
          <ColorOpt label="Background" value={p.bg} onChange={(bg) => set({ bg })} />
          <Range label="Text size" value={p.fontScale ?? 1} min={0.3} max={3} step={0.05} onChange={(fontScale) => set({ fontScale })} format={(v) => `${Math.round(v * 100)}%`} />
          <div className="grid-2">
            <Select
              label="Weight"
              value={String(p.weight || '')}
              onChange={(w) => set({ weight: w ? Number(w) : undefined })}
              options={[['', 'Default'], ...[300, 400, 500, 600, 700, 800, 900].map((w) => [String(w), String(w)])]}
            />
            <Select label="Font" value={p.font || ''} onChange={(font) => set({ font: font || undefined })} options={[['', 'Default'], ...FONTS.map((f) => [f, f])]} />
            <Select
              label="Text align"
              value={p.align || ''}
              onChange={(align) => set({ align: align || undefined })}
              options={[
                ['', 'Default'],
                ['left', 'Left'],
                ['center', 'Center'],
                ['right', 'Right'],
              ]}
            />
            <Num label="Padding (px)" value={p.padding || 0} min={0} onChange={(padding) => set({ padding: Math.max(0, padding) || undefined })} />
            <Num label="Corner radius" value={p.radius || 0} min={0} onChange={(radius) => set({ radius: Math.max(0, radius) || undefined })} />
          </div>
          <Range label="Opacity" value={p.opacity ?? 1} min={0} max={1} step={0.05} onChange={(opacity) => set({ opacity })} format={(v) => `${Math.round(v * 100)}%`} />
          <Toggle label="UPPERCASE" checked={p.upper} onChange={(upper) => set({ upper })} />
        </>
      )}
      <small className="muted">
        Styles every <code>.{part.cls}</code> in this layer.
      </small>
    </div>
  );
}

export function PartsSection({ layer, update }) {
  const found = useParts(layer.id);
  const [open, setOpen] = useState(null);
  const saved = layer.parts || {};
  // Also list styled parts that are not on screen right now (so they can be reset).
  const list = [...found, ...Object.keys(saved).filter((c) => !found.some((p) => p.cls === c)).map((cls) => ({ cls, count: 0, label: cls }))];
  const setPart = (cls, value) => {
    const next = { ...saved };
    if (isSet(value)) next[cls] = value;
    else delete next[cls];
    update({ parts: next });
  };
  const styled = Object.keys(saved).filter((c) => isSet(saved[c])).length;
  return (
    <Section title="Inner elements" defaultOpen={false} extra={styled ? <span className="mk-badge">{styled}</span> : null}>
      <small className="muted">Restyle or hide any piece inside this layer: titles, rows, names, bars, icons… Hover a row to see it on the canvas.</small>
      {!list.length && <p className="muted part-empty">No inner elements found yet.</p>}
      <ul className="part-list">
        {list.map((p) => (
          <li key={p.cls} className={`part-item ${open === p.cls ? 'open' : ''}`}>
            <button
              type="button"
              className="part-row"
              onClick={() => setOpen(open === p.cls ? null : p.cls)}
              onMouseEnter={() => highlight(layer.id, p.cls, true)}
              onMouseLeave={() => highlight(layer.id, p.cls, false)}
            >
              <span className={`part-dot ${isSet(saved[p.cls]) ? 'on' : ''}`} />
              <span className="part-name">{p.label}</span>
              <code className="part-cls">.{p.cls}</code>
              {p.count > 1 && <span className="muted part-count">×{p.count}</span>}
              {saved[p.cls]?.hidden && <span title="Hidden">🚫</span>}
            </button>
            {open === p.cls && (
              <>
                <PartEditor part={p} value={saved[p.cls]} onChange={(v) => setPart(p.cls, v)} />
                {isSet(saved[p.cls]) && (
                  <button type="button" className="mk-btn mk-btn--sm mk-btn--block" onClick={() => setPart(p.cls, null)}>
                    Reset this element
                  </button>
                )}
              </>
            )}
          </li>
        ))}
      </ul>
      {styled > 0 && (
        <button type="button" className="mk-btn mk-btn--sm mk-btn--block" onClick={() => update({ parts: {} })}>
          Reset all inner elements
        </button>
      )}
    </Section>
  );
}

/* ---------- custom CSS ---------- */

export function CssSection({ layer, update }) {
  return (
    <Section title="Custom CSS" defaultOpen={false} extra={layer.css?.trim() ? <span className="mk-badge">on</span> : null}>
      <Field label="CSS for this layer only" hint="Applies to this layer only. Plain declarations style the layer box; nest selectors for inner elements. Add !important to beat a widget's own inline styles.">
        <textarea
          className="mk-input mk-input--code"
          rows={7}
          spellCheck={false}
          value={layer.css || ''}
          placeholder={'filter: drop-shadow(0 0 12px #ff3d6e);\n\n.w-row-name {\n  color: gold !important;\n}'}
          onChange={(e) => update({ css: e.target.value })}
        />
      </Field>
    </Section>
  );
}

/* ---------- import / export ---------- */

export function TransferDialog({ open, onClose, config, user, selected, onImport }) {
  const [scope, setScope] = useState('all');
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [pending, setPending] = useState(null);
  const [mode, setMode] = useState('add');
  const [useCanvas, setUseCanvas] = useState(false);
  const [paste, setPaste] = useState('');
  const fileRef = useRef(null);

  const layersFor = () => (scope === 'selected' && selected ? [selected] : scope === 'visible' ? config.layers.filter((l) => l.visible) : config.layers);
  const baseName = scope === 'selected' && selected ? `${user}-${selected.name}` : `${user}-overlay`;
  const fileName = (fmt) => `${baseName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${new Date().toISOString().slice(0, 10)}.${EXT[fmt]}`;

  const doExport = async (fmt) => {
    setErr('');
    try {
      const layers = layersFor();
      const text = await serialize(exportDoc(config, layers), fmt, scope === 'selected' && selected ? `Layer: ${selected.name}` : `Overlay: ${user}`);
      download(text, fileName(fmt), MIME[fmt]);
      setMsg(`Downloaded ${fileName(fmt)} (${layers.length} layer${layers.length === 1 ? '' : 's'})`);
    } catch (e) {
      setErr(e.message);
    }
  };
  const copy = async (fmt) => {
    setErr('');
    try {
      await navigator.clipboard.writeText(await serialize(exportDoc(config, layersFor()), fmt));
      setMsg(`Copied as ${fmt.toUpperCase()}`);
    } catch (e) {
      setErr(e.message);
    }
  };
  const read = async (text, name) => {
    setErr('');
    setMsg('');
    try {
      const data = normalizeImport(await parseText(text, name));
      if (!data.layers.length) throw new Error(`No usable layers in ${name || 'the text'}${data.skipped ? ` (${data.skipped} of an unknown type)` : ''}.`);
      setPending({ name: name || 'Pasted text', ...data });
      setUseCanvas(false);
    } catch (e) {
      setPending(null);
      setErr(e.message);
    }
  };
  const close = () => {
    setPending(null);
    setErr('');
    setMsg('');
    setPaste('');
    onClose();
  };
  const apply = () => {
    onImport({ mode, layers: pending.layers, canvas: useCanvas ? pending.canvas : null, fromCanvas: pending.canvas, stream: mode === 'replace' ? pending.stream : null });
    close();
  };
  const canvasDiffers = pending?.canvas && (pending.canvas.width !== config.canvas.width || pending.canvas.height !== config.canvas.height);

  return (
    <Dialog open={open} onClose={close} className="transfer-dialog">
      <div className="transfer-head">
        <h2>Import / export</h2>
        <button type="button" className="mk-btn mk-btn--sm" onClick={close} aria-label="Close">
          ✕
        </button>
      </div>

      <section className="transfer-block">
        <h4>Export</h4>
        <Select
          label="What to export"
          value={scope}
          onChange={setScope}
          options={[
            ['all', `Whole screen · ${config.layers.length} layers`],
            ['visible', `Visible layers · ${config.layers.filter((l) => l.visible).length}`],
            ...(selected ? [['selected', `Selected layer · ${selected.name}`]] : []),
          ]}
        />
        <div className="btn-grid-3">
          <button type="button" className="mk-btn mk-btn--sm mk-btn--primary" onClick={() => doExport('json')}>
            ⬇ JSON
          </button>
          <button type="button" className="mk-btn mk-btn--sm mk-btn--primary" onClick={() => doExport('yaml')}>
            ⬇ YAML
          </button>
          <button type="button" className="mk-btn mk-btn--sm mk-btn--primary" onClick={() => doExport('md')}>
            ⬇ Markdown
          </button>
          <button type="button" className="mk-btn mk-btn--sm" onClick={() => copy('json')}>
            Copy JSON
          </button>
          <button type="button" className="mk-btn mk-btn--sm" onClick={() => copy('yaml')}>
            Copy YAML
          </button>
          <button type="button" className="mk-btn mk-btn--sm" onClick={() => copy('md')}>
            Copy MD
          </button>
        </div>
        <small className="muted">Includes canvas size, YouTube stream and every layer setting. Uploaded images stay as links.</small>
      </section>

      <section className="transfer-block">
        <h4>Import</h4>
        {!pending ? (
          <>
            <button type="button" className="mk-btn mk-btn--block" onClick={() => fileRef.current?.click()}>
              📂 Choose a .json, .yml or .md file
            </button>
            <input
              ref={fileRef}
              hidden
              type="file"
              accept={FILE_TYPES}
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (f) read(await f.text(), f.name);
              }}
            />
            <Field label="…or paste JSON, YAML or Markdown">
              <textarea className="mk-input mk-input--code" rows={4} spellCheck={false} value={paste} onChange={(e) => setPaste(e.target.value)} placeholder="layers:&#10;  - type: text&#10;    text: Hello" />
            </Field>
            <button type="button" className="mk-btn mk-btn--sm mk-btn--block" disabled={!paste.trim()} onClick={() => read(paste, '')}>
              Read pasted text
            </button>
          </>
        ) : (
          <div className="import-preview">
            <p>
              <strong>{pending.name}</strong>: {pending.layers.length} layer{pending.layers.length === 1 ? '' : 's'}
              {pending.canvas ? ` · canvas ${pending.canvas.width}×${pending.canvas.height}` : ''}
              {pending.skipped ? ` · ${pending.skipped} skipped (unknown type)` : ''}
            </p>
            <ul className="import-list">
              {pending.layers.slice(0, 8).map((l) => (
                <li key={l.id}>
                  {typeInfo(l.type).icon} {l.name}
                </li>
              ))}
              {pending.layers.length > 8 && <li className="muted">…and {pending.layers.length - 8} more</li>}
            </ul>
            <div className="mk-tabs" role="group">
              <button type="button" className={`mk-tab ${mode === 'add' ? 'is-active' : ''}`} aria-pressed={mode === 'add'} onClick={() => setMode('add')}>
                Add to this screen
              </button>
              <button type="button" className={`mk-tab ${mode === 'replace' ? 'is-active' : ''}`} aria-pressed={mode === 'replace'} onClick={() => setMode('replace')}>
                Replace all layers
              </button>
            </div>
            {canvasDiffers && <Toggle label={`Also switch canvas to ${pending.canvas.width}×${pending.canvas.height}`} checked={useCanvas} onChange={setUseCanvas} />}
            {mode === 'replace' && <div className="mk-alert mk-alert--warn">Replaces your {config.layers.length} current layers. You can undo with ⌘/Ctrl+Z.</div>}
            <div className="btn-row">
              <button type="button" className="mk-btn" onClick={() => setPending(null)}>
                Back
              </button>
              <button type="button" className="mk-btn mk-btn--primary" onClick={apply}>
                {mode === 'replace' ? 'Replace' : 'Add'} {pending.layers.length} layer{pending.layers.length === 1 ? '' : 's'}
              </button>
            </div>
          </div>
        )}
      </section>
      {err && <div className="mk-alert mk-alert--danger">{err}</div>}
      {msg && <div className="mk-alert mk-alert--success">{msg}</div>}
    </Dialog>
  );
}
