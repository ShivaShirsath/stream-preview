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

