// Layer views: /:user/preview shows the whole overlay; the query string can pick some layers so
// each one runs as its own small page (one web view per layer in Camo / OBS):
//
//   ?l=2               layer number 2, counted from the bottom of the stack (1 = bottom)
//   ?layer=live-chat-1  a layer by name (case and dashes ignored) or by id: survives reordering
//   ?component=liveChat every layer of that kind (liveBadge, dateAndTime, giveaway…)
//   Several values: ?l=1,3  ·  ?component=liveChat,liveBadge
//   Picked layers show even when "Visible on stream" is off (that only hides them on the full overlay).
//
//   &view=canvas  keep the picked layers where they sit on the full canvas (stack full-size web views)
//   &mode=…       fluid (one layer: it re-flows to fill the web view, never stretched) · contain ·
//                 cover · stretch
//
// Pure functions, no React: used by pages/Preview.jsx and pages/OverlaySettings.jsx.
import { unpinned } from './layer-style';

// Friendly component names for ?component= (the internal type names work too).
export const COMPONENT_NAMES = {
  image: 'image',
  svg: 'animatedSvg',
  text: 'text',
  chat: 'liveChat',
  shape: 'shape',
  video: 'video',
  web: 'webPage',
  clock: 'dateAndTime',
  timer: 'countdown',
  ticker: 'ticker',
  socials: 'socials',
  alerts: 'alertBox',
  events: 'recentEvents',
  goal: 'goalBar',
  stat: 'statLabel',
  poll: 'chatPoll',
  leaderboard: 'topChatters',
  emojiwall: 'emojiWall',
  qrcode: 'qrCode',
  counter: 'counter',
  weather: 'weather',
  schedule: 'schedule',
  scene: 'sceneScreen',
  lowerthird: 'lowerThird',
  slideshow: 'slideshow',
  effects: 'effects',
  credits: 'creditsRoll',
  subathon: 'subathonTimer',
  supticker: 'supporterTicker',
  livebadge: 'liveBadge',
  graph: 'viewerGraph',
  giveaway: 'giveaway',
  qna: 'qna',
  wordcloud: 'wordCloud',
  hype: 'hypeMeter',
  wheel: 'spinWheel',
};
export const componentName = (type) => COMPONENT_NAMES[type] || type;

export const FIT_MODES = ['stretch', 'contain', 'cover', 'fluid'];
const norm = (s) =>
  String(s ?? '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]/g, '');

// "Live chat 1" → "live-chat-1"
export const slugify = (name) =>
  String(name || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-') || 'layer';

// The ?layer= value for a layer: its name, unless another layer has the same name (then its id).
export function layerKey(layer, layers) {
  const n = norm(layer.name);
  return n && layers.filter((l) => norm(l.name) === n).length === 1 ? slugify(layer.name) : layer.id;
}

export function parseSelection(search) {
  const p = new URLSearchParams(search);
  const list = (k) =>
    p
      .getAll(k)
      .flatMap((v) => v.split(','))
      .map((s) => s.trim())
      .filter(Boolean);
  const sel = {
    numbers: list('l').map(Number).filter((n) => Number.isInteger(n) && n > 0),
    layers: list('layer'),
    components: list('component').map(norm),
    view: p.get('view') === 'canvas' ? 'canvas' : 'layer',
    mode: FIT_MODES.includes(p.get('mode')) ? p.get('mode') : '',
  };
  sel.active = Boolean(sel.numbers.length || sel.layers.length || sel.components.length);
  return sel;
}

// Picked layers, in stack order (bottom → top). Numbers count every layer, hidden ones included.
export function selectLayers(layers, sel) {
  return layers.filter(
    (l, i) =>
      sel.numbers.includes(i + 1) ||
      sel.layers.some((k) => k === l.id || (norm(k) && norm(k) === norm(l.name))) ||
      sel.components.some((c) => c === norm(l.type) || c === norm(COMPONENT_NAMES[l.type])),
  );
}

// What to draw for a viewport: a stage config, its scale and its offset inside the viewport.
export function buildView(config, sel, vp) {
  let stage = config;
  let mode = sel.mode;
  if (!sel.active) {
    if (!mode || mode === 'fluid') mode = FIT_MODES.includes(config.canvas.mode) ? config.canvas.mode : 'stretch';
  } else {
    // A layer page always shows the layers it picks: "Visible on stream" only hides a layer from the
    // full overlay, so a hidden layer can still be previewed (and run) on its own page.
    const picked = selectLayers(config.layers, sel).map((l) => (l.visible ? l : { ...l, visible: true }));
    if (!picked.length) return { empty: true };
    if (sel.view === 'canvas') {
      // Same size and place as on the full overlay, with only these layers.
      stage = { ...config, layers: picked };
      if (!mode || mode === 'fluid') mode = FIT_MODES.includes(config.canvas.mode) ? config.canvas.mode : 'stretch';
    } else if (picked.length === 1 && (!mode || mode === 'fluid')) {
      // Fluid: the layer becomes the web view. It keeps its design scale (as if fitted) and grows in
      // the other direction, so it fills the view edge to edge without stretching: a tall web view
      // shows more chat, a wide one a longer ticker.
      const l = picked[0];
      const s = Math.min(vp.w / l.w, vp.h / l.h);
      const w = Math.max(1, Math.round(vp.w / s));
      const h = Math.max(1, Math.round(vp.h / s));
      stage = { ...config, canvas: { ...config.canvas, width: w, height: h }, layers: [unpinned(l, { x: 0, y: 0, w, h })] };
      mode = 'stretch';
    } else {
      // Several layers (or a fixed mode): crop the canvas to the box around them.
      const x0 = Math.min(...picked.map((l) => l.x));
      const y0 = Math.min(...picked.map((l) => l.y));
      const x1 = Math.max(...picked.map((l) => l.x + l.w));
      const y1 = Math.max(...picked.map((l) => l.y + l.h));
      stage = {
        ...config,
        canvas: { ...config.canvas, width: Math.max(1, x1 - x0), height: Math.max(1, y1 - y0) },
        layers: picked.map((l) => ({ ...l, x: l.x - x0, y: l.y - y0 })),
      };
      if (!mode || mode === 'fluid') mode = 'contain';
    }
  }
  const { width, height } = stage.canvas;
  let sx = vp.w / width;
  let sy = vp.h / height;
  if (mode === 'contain') sx = sy = Math.min(sx, sy);
  else if (mode === 'cover') sx = sy = Math.max(sx, sy);
  return {
    stage,
    mode,
    scale: mode === 'stretch' ? { x: sx, y: sy } : sx,
    offset: { left: (vp.w - width * sx) / 2, top: (vp.h - height * sy) / 2 },
  };
}

// Links for one layer (index = its position in config.layers, 0 = bottom).
export function layerLinks(base, layer, index, layers) {
  return {
    byName: `${base}?layer=${encodeURIComponent(layerKey(layer, layers))}`,
    byNumber: `${base}?l=${index + 1}`,
    byComponent: `${base}?component=${componentName(layer.type)}`,
    onCanvas: `${base}?layer=${encodeURIComponent(layerKey(layer, layers))}&view=canvas`,
    // The studio focused on this one layer (settings + live controls), e.g. on a phone mid-stream.
    panel: `${new URL(base).origin}/admin?layer=${encodeURIComponent(layerKey(layer, layers))}`,
  };
}
