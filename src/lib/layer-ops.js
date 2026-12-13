// Layer arranging (align, fill, nudge) and overlay import / export (JSON, YAML, Markdown).
// Pure functions, no React: used by pages/Admin.jsx.
import { uid } from './layers';
import { ALL_TYPES, typeInfo } from './widgets';

/* ---------- arrange ---------- */

// The 9 alignment spots, row by row: [key, label, icon].
export const ALIGN_SPOTS = [
  ['top-left', 'Top left', '↖'],
  ['top', 'Top center', '↑'],
  ['top-right', 'Top right', '↗'],
  ['left', 'Middle left', '←'],
  ['center', 'Center', '•'],
  ['right', 'Middle right', '→'],
  ['bottom-left', 'Bottom left', '↙'],
  ['bottom', 'Bottom center', '↓'],
  ['bottom-right', 'Bottom right', '↘'],
];

// Position for a spot, `margin` px in from the canvas edges. Only the axes the spot names move:
// "top" keeps x, "left" keeps y, "center" centres both.
export function alignTo(layer, canvas, spot, margin = 0) {
  const { width: W, height: H } = canvas;
  const m = Number(margin) || 0;
  const xs = { left: m, center: Math.round((W - layer.w) / 2), right: W - layer.w - m };
  const ys = { top: m, middle: Math.round((H - layer.h) / 2), bottom: H - layer.h - m };
  const [v, h] = {
    'top-left': ['top', 'left'],
    top: ['top', 'center'],
    'top-right': ['top', 'right'],
    left: ['middle', 'left'],
    center: ['middle', 'center'],
    right: ['middle', 'right'],
    'bottom-left': ['bottom', 'left'],
    bottom: ['bottom', 'center'],
    'bottom-right': ['bottom', 'right'],
  }[spot] || ['middle', 'center'];
  // Also pins those edges (CSS-style: pinning the bottom makes the top auto).
  return { x: Math.round(xs[h]), y: Math.round(ys[v]), ax: h, ay: v };
}

// The 3×3 spot a layer is pinned to, or '' when an axis fills the screen.
export function pinSpot(layer) {
  const h = layer.ax || 'left';
  const v = layer.ay || 'top';
  if (h === 'fill' || v === 'fill') return '';
  const key = `${v}-${h}`;
  return { 'top-center': 'top', 'middle-left': 'left', 'middle-center': 'center', 'middle-right': 'right', 'bottom-center': 'bottom' }[key] || key;
}

// Align on one axis only: x = left | center | right, y = top | middle | bottom.
export function alignAxis(layer, canvas, axis, where, margin = 0) {
  const m = Number(margin) || 0;
  if (axis === 'x') {
    const W = canvas.width;
    return { x: Math.round({ left: m, center: (W - layer.w) / 2, right: W - layer.w - m }[where]), ax: where };
  }
  const H = canvas.height;
  return { y: Math.round({ top: m, middle: (H - layer.h) / 2, bottom: H - layer.h - m }[where]), ay: where };
}

// Stretch to the canvas width, height or both, keeping `margin` px from the edges.
export function fillTo(canvas, what, margin = 0) {
  const m = Math.max(0, Number(margin) || 0);
  const w = Math.max(20, canvas.width - 2 * m);
  const h = Math.max(20, canvas.height - 2 * m);
  if (what === 'width') return { x: m, w, ax: 'fill', sw: 'fixed' };
  if (what === 'height') return { y: m, h, ay: 'fill', sh: 'fixed' };
  return { x: m, y: m, w, h, ax: 'fill', ay: 'fill', sw: 'fixed', sh: 'fixed' };
}

// Size to the content on both axes (an axis that fills the screen goes back to its left / top pin).
export function fitContent(layer, axes = 'both') {
  const p = {};
  if (axes !== 'height') Object.assign(p, { sw: 'fit' }, layer.ax === 'fill' ? { ax: 'left' } : {});
  if (axes !== 'width') Object.assign(p, { sh: 'fit' }, layer.ay === 'fill' ? { ay: 'top' } : {});
  return p;
}

// A size change keeps the pinned edge still: right-pinned layers grow to the left, centred ones from
// the middle. Typing a size on an axis that fills the screen pins it left / top instead.
export function keepPins(l, patch) {
  const out = { ...patch };
  if ('w' in patch && !('x' in patch)) {
    if (l.ax === 'right') out.x = l.x + l.w - patch.w;
    else if (l.ax === 'center') out.x = Math.round(l.x + (l.w - patch.w) / 2);
    else if (l.ax === 'fill' && !('ax' in patch)) out.ax = 'left';
  }
  if ('h' in patch && !('y' in patch)) {
    if (l.ay === 'bottom') out.y = l.y + l.h - patch.h;
    else if (l.ay === 'middle') out.y = Math.round(l.y + (l.h - patch.h) / 2);
    else if (l.ay === 'fill' && !('ay' in patch)) out.ay = 'top';
  }
  return out;
}

// Canvas size changed: pinned layers keep their gaps to the pinned edges (fill layers stretch).
export function repinLayers(layers, from, to) {
  const dw = to.width - from.width;
  const dh = to.height - from.height;
  if (!dw && !dh) return layers;
  return layers.map((l) => {
    const p = {};
    if (l.ax === 'right') p.x = l.x + dw;
    else if (l.ax === 'center') p.x = Math.round(l.x + dw / 2);
    else if (l.ax === 'fill') p.w = Math.max(20, l.w + dw);
    if (l.ay === 'bottom') p.y = l.y + dh;
    else if (l.ay === 'middle') p.y = Math.round(l.y + dh / 2);
    else if (l.ay === 'fill') p.h = Math.max(20, l.h + dh);
    return Object.keys(p).length ? { ...l, ...p } : l;
  });
}

// Scale both sides by a factor around the layer's centre.
export function scaleBy(layer, f) {
  const w = Math.max(20, Math.round(layer.w * f));
  const h = Math.max(20, Math.round(layer.h * f));
  return { w, h, x: Math.round(layer.x + (layer.w - w) / 2), y: Math.round(layer.y + (layer.h - h) / 2) };
}

/* ---------- inner elements (parts) ---------- */

// Class names that are layout plumbing, not something to style.
const SKIP_CLASS = /^(fill|anim-|layer$|layer-box|editable|selected|locked|hidden-layer|handle|part-highlight|is-|mk-)/;

// The distinct inner class names rendered inside a layer element, in document order, with counts.
export function scanParts(el) {
  if (!el) return [];
  const box = el.querySelector('.layer-box') || el;
  const seen = new Map();
  box.querySelectorAll('[class]').forEach((node) => {
    const cls = typeof node.className === 'string' ? node.className : node.getAttribute('class') || '';
    cls
      .split(/\s+/)
      .filter((c) => c && !SKIP_CLASS.test(c) && /^[a-z][\w-]*$/i.test(c))
      .forEach((c) => seen.set(c, (seen.get(c) || 0) + 1));
  });
  return [...seen].map(([cls, count]) => ({ cls, count, label: partLabel(cls) }));
}

// "w-row-name" → "Row name"
export const partLabel = (cls) => {
  const s = cls.replace(/^(w|c|chat|layer)-/, '').replace(/[-_]+/g, ' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
};

export { layerCss } from './layer-style';

/* ---------- import / export ---------- */

export const EXPORT_FORMAT = 'stream-preview/overlay';
export const FILE_TYPES = '.json,.yml,.yaml,.md,.markdown,application/json,text/yaml,text/markdown';

const loadYaml = () => import('yaml');

// What goes in an export: the canvas, the stream and the layers (all, or the picked ones).
export function exportDoc(config, layers = config.layers) {
  return {
    format: EXPORT_FORMAT,
    version: 1,
    exportedAt: new Date().toISOString(),
    canvas: config.canvas,
    stream: config.stream || { video: '' },
    layers,
  };
}

const mdCell = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');

export async function serialize(doc, format, title = 'Overlay') {
  if (format === 'json') return JSON.stringify(doc, null, 2);
  const YAML = await loadYaml();
  const yaml = YAML.stringify(doc, { lineWidth: 0 });
  if (format === 'yaml') return yaml;
  // Markdown: a readable summary, then the data in a fenced yaml block that import reads back.
  const rows = doc.layers.map(
    (l, i) =>
      `| ${i + 1} | ${mdCell(l.name)} | ${mdCell(typeInfo(l.type).label)} | ${l.x}, ${l.y} | ${l.w} × ${l.h} | ${l.visible ? 'yes' : 'no'} |`,
  );
  return [
    `# ${title}`,
    '',
    `Exported ${new Date(doc.exportedAt).toLocaleString()} · canvas ${doc.canvas.width} × ${doc.canvas.height} · ${doc.layers.length} layer${doc.layers.length === 1 ? '' : 's'}`,
    '',
    '| # | Layer | Type | Position (x, y) | Size | Visible |',
    '| - | ----- | ---- | --------------- | ---- | ------- |',
    ...rows,
    '',
    '## Data',
    '',
    'Import this file in the Stream Preview studio (Import / export → Import file). Edit the YAML below to change layers.',
    '',
    '```yaml',
    yaml.trimEnd(),
    '```',
    '',
  ].join('\n');
}

export const MIME = { json: 'application/json', yaml: 'text/yaml', md: 'text/markdown' };
export const EXT = { json: 'json', yaml: 'yml', md: 'md' };

export function download(text, filename, mime) {
  const url = URL.createObjectURL(new Blob([text], { type: `${mime};charset=utf-8` }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Reads JSON, YAML or Markdown (the first ```json / ```yaml block, or the whole file).
export async function parseText(text, filename = '') {
  let src = String(text || '').replace(/^\uFEFF/, '');
  const fence = src.match(/```[ \t]*(json|ya?ml)?[^\n]*\n([\s\S]*?)```/i);
  if (fence && (/\.(md|markdown)$/i.test(filename) || !/^\s*[[{]/.test(src))) src = fence[2];
  const trimmed = src.trim();
  if (!trimmed) throw new Error('The file is empty.');
  if (/^[[{]/.test(trimmed)) {
    try {
      return JSON.parse(trimmed);
    } catch (e) {
      if (/\.json$/i.test(filename)) throw new Error(`Not valid JSON: ${e.message}`);
    }
  }
  const YAML = await loadYaml();
  try {
    return YAML.parse(trimmed);
  } catch (e) {
    throw new Error(`Could not read the file as JSON or YAML: ${e.message}`);
  }
}

const num = (v, fallback) => (Number.isFinite(Number(v)) ? Math.round(Number(v)) : fallback);

// Accepts an export, a bare config ({ canvas, layers }), a list of layers or one layer.
// Returns { canvas?, stream?, layers, skipped } with clean, known layer types.
export function normalizeImport(data) {
  if (!data || typeof data !== 'object') throw new Error('The file has no overlay data.');
  let layers;
  if (Array.isArray(data)) layers = data;
  else if (Array.isArray(data.layers)) layers = data.layers;
  else if (data.type) layers = [data];
  else throw new Error('No layers found. Expected a "layers" list.');
  let skipped = 0;
  const clean = [];
  for (const l of layers) {
    if (!l || typeof l !== 'object' || !ALL_TYPES[l.type]) {
      skipped += 1;
      continue;
    }
    clean.push({
      ...l,
      id: typeof l.id === 'string' && l.id ? l.id : uid(),
      name: String(l.name || typeInfo(l.type).label),
      visible: l.visible !== false,
      x: num(l.x, 0),
      y: num(l.y, 0),
      w: Math.max(20, num(l.w, 400)),
      h: Math.max(20, num(l.h, 300)),
      rotation: Number(l.rotation) || 0,
      opacity: l.opacity == null ? 1 : Math.min(1, Math.max(0, Number(l.opacity))),
      radius: Number(l.radius) || 0,
      anim: { enter: 'fade', loop: 'none', duration: 0.8, delay: 0, loopDuration: 3, ...(l.anim || {}) },
    });
  }
  const canvas =
    data.canvas && Number(data.canvas.width) && Number(data.canvas.height)
      ? { width: num(data.canvas.width), height: num(data.canvas.height), mode: data.canvas.mode || 'stretch' }
      : null;
  return { canvas, stream: data.stream && typeof data.stream === 'object' ? data.stream : null, layers: clean, skipped };
}

// New ids for imported layers that clash with existing ones (or always, when adding copies).
export function withFreshIds(layers, existing = [], always = false) {
  const taken = new Set(existing.map((l) => l.id));
  return layers.map((l) => {
    const id = always || taken.has(l.id) ? uid() : l.id;
    taken.add(id);
    return { ...l, id };
  });
}
