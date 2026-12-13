// Per-layer box styling for the overlay renderer (components/OverlayStage.jsx). No imports, so the
// lightweight /:user/preview pages stay small.

// Inline styles for a layer's box (.layer-box): background, border, padding, shadow, clipping.
export const SHADOWS = {
  soft: '0 8px 24px rgba(0,0,0,0.35)',
  strong: '0 18px 50px rgba(0,0,0,0.6)',
  glow: '0 0 28px color-mix(in oklab, currentColor 70%, transparent)',
  outline: '0 0 0 3px rgba(255,255,255,0.9)',
};

export function boxStyle(layer) {
  const b = layer.box || {};
  const s = { borderRadius: layer.radius || 0 };
  if (layer.overflow === 'hidden') s.overflow = 'hidden';
  if (b.bg) s.background = b.bg;
  if (b.borderWidth) s.border = `${b.borderWidth}px ${b.borderStyle || 'solid'} ${b.borderColor || '#ffffff'}`;
  if (b.padding) s.padding = b.padding;
  if (b.shadow && SHADOWS[b.shadow]) s.boxShadow = SHADOWS[b.shadow];
  if (b.blur) s.backdropFilter = s.WebkitBackdropFilter = `blur(${b.blur}px)`;
  return s;
}

// CSS for a layer's box options, inner-part overrides and custom CSS, scoped to [data-lid].
// Part rules use !important so they beat the inline styles widgets set.
export function layerCss(layer) {
  const scope = `[data-lid="${String(layer.id).replace(/["\\]/g, '')}"]`;
  const out = [];
  for (const [cls, p] of Object.entries(layer.parts || {})) {
    if (!p || !/^[a-z][\w-]*$/i.test(cls)) continue;
    const d = [];
    if (p.hidden) d.push('display:none');
    if (p.color) d.push(`color:${p.color}`);
    if (p.bg) d.push(`background:${p.bg}`);
    if (p.fontScale && p.fontScale !== 1) d.push(`font-size:${Math.round(p.fontScale * 100)}%`);
    if (p.weight) d.push(`font-weight:${p.weight}`);
    if (p.font) d.push(`font-family:'${String(p.font).replace(/'/g, '')}',system-ui,sans-serif`);
    if (p.opacity != null && p.opacity !== 1) d.push(`opacity:${p.opacity}`);
    if (p.radius) d.push(`border-radius:${p.radius}px`);
    if (p.padding) d.push(`padding:${p.padding}px`);
    if (p.upper) d.push('text-transform:uppercase');
    if (p.align) d.push(`text-align:${p.align}`);
    if (d.length) out.push(`${scope} .${cls}{${d.map((x) => `${x} !important`).join(';')}}`);
  }
  // Custom CSS is nested inside the layer's scope: "& { }" is the layer, ".w-row { }" an inner element.
  if (layer.css && layer.css.trim()) out.push(`${scope}{${layer.css.replace(/<\/?style/gi, '')}}`);
  return out.join('\n');
}


// Where a layer sits on the stage. Layers keep a resolved box (x, y, w, h) for the current canvas,
// plus pins, CSS-style: ax = left | center | right | fill, ay = top | middle | bottom | fill (pinning the
// bottom makes the top "auto"), and per-axis sizing sw / sh = fixed | fit (fit = the content's size).
// A fixed axis draws from the box directly; a fit axis lets the browser size the content and keeps the
// pinned edge where the box puts it: right pin → right gap, center pin → centred, left pin → left gap.
export const fitsWidth = (l) => l.sw === 'fit' && l.ax !== 'fill';
export const fitsHeight = (l) => l.sh === 'fit' && l.ay !== 'fill';

export function placeStyle(layer, canvas) {
  const W = canvas?.width || 0;
  const H = canvas?.height || 0;
  const s = {};
  if (!fitsWidth(layer)) {
    s.left = layer.x;
    s.width = layer.w;
  } else {
    s.minWidth = 40;
    if (layer.ax === 'right') s.right = W - layer.x - layer.w;
    else if (layer.ax === 'center') {
      // Centred between left/right insets (shifted by the box's offset from the middle).
      const c = layer.x + layer.w / 2 - W / 2;
      Object.assign(s, { left: Math.max(0, 2 * c), right: Math.max(0, -2 * c), marginLeft: 'auto', marginRight: 'auto', width: 'fit-content' });
    } else s.left = layer.x;
  }
  if (!fitsHeight(layer)) {
    s.top = layer.y;
    s.height = layer.h;
  } else {
    s.minHeight = 40;
    if (layer.ay === 'bottom') s.bottom = H - layer.y - layer.h;
    else if (layer.ay === 'middle') {
      const c = layer.y + layer.h / 2 - H / 2;
      Object.assign(s, { top: Math.max(0, 2 * c), bottom: Math.max(0, -2 * c), marginTop: 'auto', marginBottom: 'auto', height: 'fit-content' });
    } else s.top = layer.y;
  }
  return s;
}

// The layer drawn on its own (a layer page, the focused panel): fixed box, pinned top-left.
export const unpinned = (l, box) => ({ ...l, ...box, ax: 'left', ay: 'top', sw: 'fixed', sh: 'fixed' });
