export const USERS = ['shiva', 'shakti', 'rohan'];

export const ENTER_ANIMATIONS = [
  ['none', 'None'],
  ['fade', 'Fade in'],
  ['slide-up', 'Slide up'],
  ['slide-down', 'Slide down'],
  ['slide-left', 'Slide in from right'],
  ['slide-right', 'Slide in from left'],
  ['zoom', 'Zoom in'],
  ['bounce-in', 'Bounce in'],
  ['flip', 'Flip in'],
];

export const LOOP_ANIMATIONS = [
  ['none', 'None'],
  ['float', 'Float'],
  ['pulse', 'Pulse'],
  ['bounce', 'Bounce'],
  ['wiggle', 'Wiggle'],
  ['swing', 'Swing'],
  ['spin', 'Spin'],
  ['glow', 'Glow'],
];

export const CANVAS_PRESETS = [
  [2160, 3840, '4K vertical · 9:16'],
  [1920, 1080, '1080p · 16:9'],
  [1280, 720, '720p · 16:9'],
  [2560, 1440, '1440p · 16:9'],
  [3840, 2160, '4K · 16:9'],
  [1080, 1920, 'Vertical · 9:16'],
  [1080, 1080, 'Square · 1:1'],
  [2560, 1080, 'Ultrawide · 21:9'],
];

// Custom canvas sizes stay within 4K in either orientation: each side 240–3840 px, and only one side
// may be longer than 2160 (3840×2160 landscape, 2160×3840 portrait). The server applies the same limits.
export const CANVAS_MIN = 240;
export const CANVAS_MAX = 3840;
export const CANVAS_MAX_SHORT = 2160;
// Largest allowed value for one side, given the other side.
export const canvasMaxFor = (other) => (other > CANVAS_MAX_SHORT ? CANVAS_MAX_SHORT : CANVAS_MAX);

// Default canvas for new overlays: vertical 4K, full screen.
export const DEFAULT_CANVAS = { width: 2160, height: 3840, mode: 'stretch' };

// How the overlay fills the web view / browser source showing /:user/preview.
export const FIT_MODES = [
  ['stretch', 'Full screen: fill the whole view (recommended)'],
  ['contain', 'Fit: keep ratio, centred'],
  ['cover', 'Fill: keep ratio, crop edges'],
];

export const FONTS = ['Plus Jakarta Sans', 'Inter', 'Poppins', 'Bebas Neue', 'Montserrat', 'Arial', 'Georgia', 'Courier New'];

export const LAYER_TYPES = {
  image: { label: 'Image / GIF', icon: '🖼️' },
  svg: { label: 'SVG', icon: '✨' },
  chat: { label: 'Live chat', icon: '💬' },
  text: { label: 'Text', icon: '🔤' },
};

export const SAMPLE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 90">
  <defs>
    <linearGradient id="g" x1="0" x2="1">
      <stop offset="0" stop-color="#ff3d6e"/><stop offset="1" stop-color="#ff8a3d"/>
    </linearGradient>
  </defs>
  <style>
    .dot{animation:blink 1.2s ease-in-out infinite;transform-origin:45px 45px}
    @keyframes blink{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.35;transform:scale(.7)}}
  </style>
  <rect x="4" y="4" width="232" height="82" rx="41" fill="url(#g)"/>
  <circle class="dot" cx="45" cy="45" r="14" fill="#fff"/>
  <text x="150" y="58" font-family="Arial Black,Arial,sans-serif" font-size="38" font-weight="900" fill="#fff" text-anchor="middle">LIVE</text>
</svg>`;

export const uid = () => Math.random().toString(36).slice(2, 10);

// New layers are sized for the canvas: k = 1 on a 1080p-short-side canvas, 2 on 4K.
// Vertical canvases get full-width chat and text near the bottom.
export function createLayer(type, canvas, count) {
  const { width: W, height: H } = canvas;
  const k = Math.min(W, H) / 1080;
  const px = (n) => Math.round(n * k);
  const vertical = H > W;
  const base = {
    id: uid(),
    type,
    name: `${LAYER_TYPES[type].label} ${count + 1}`,
    visible: true,
    x: px(80),
    y: px(80),
    w: px(400),
    h: px(300),
    rotation: 0,
    opacity: 1,
    radius: 0,
    anim: { enter: 'fade', loop: 'none', duration: 0.8, delay: 0, loopDuration: 3 },
  };
  switch (type) {
    case 'image':
      return { ...base, src: '', fit: 'contain' };
    case 'svg':
      return { ...base, w: px(320), h: px(120), svg: SAMPLE_SVG, anim: { ...base.anim, enter: 'bounce-in' } };
    case 'text':
      return {
        ...base,
        x: Math.round(W * 0.06),
        y: H - px(vertical ? 520 : 200),
        w: Math.round(W * 0.88),
        h: px(120),
        text: 'Welcome to the stream!',
        fontSize: px(64),
        color: '#ffffff',
        weight: 800,
        font: 'Plus Jakarta Sans',
        align: vertical ? 'center' : 'left',
        shadow: true,
        bg: '',
        anim: { ...base.anim, enter: 'slide-right' },
      };
    case 'chat':
      return {
        ...base,
        ...(vertical
          ? { x: Math.round(W * 0.04), y: Math.round(H * 0.55), w: Math.round(W * 0.92), h: Math.round(H * 0.3) }
          : { x: W - px(560), y: px(120), w: px(500), h: Math.min(px(720), H - px(200)) }),
        anim: { ...base.anim, enter: 'slide-left' },
        chat: {
          mode: 'api',
          video: '',
          theme: 'glass',
          fontSize: px(22),
          maxMessages: 12,
          avatars: true,
          hideAfter: 0,
          pollSeconds: 5,
          darkEmbed: true,
          liveInEditor: false,
        },
      };
    default:
      return base;
  }
}

export function parseYouTubeId(input) {
  if (!input) return null;
  const s = String(input).trim();
  if (/^[\w-]{11}$/.test(s)) return s;
  try {
    const url = new URL(/^https?:\/\//.test(s) ? s : `https://${s}`);
    const v = url.searchParams.get('v');
    if (v && /^[\w-]{11}$/.test(v)) return v;
    const parts = url.pathname.split('/').filter(Boolean);
    if (url.hostname.endsWith('youtu.be') && parts[0]) return parts[0].slice(0, 11);
    const i = parts.findIndex((p) => ['live', 'embed', 'shorts', 'v'].includes(p));
    if (i >= 0 && parts[i + 1] && /^[\w-]{11}/.test(parts[i + 1])) return parts[i + 1].slice(0, 11);
  } catch {
    /* not a URL */
  }
  return null;
}

export const svgToDataUri = (svg) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg || '')}`;

// Natural size of SVG code (root width/height, else its viewBox), so "fit content" has a size to use:
// an SVG drawn through <img> without width/height has none of its own.
export function svgSize(svg) {
  const root = String(svg || '').match(/<svg\b[^>]*>/i)?.[0] || '';
  const attr = (n) => root.match(new RegExp(`\\s${n}\\s*=\\s*["']\\s*([\\d.]+)(px)?\\s*["']`, 'i'))?.[1];
  let w = Number(attr('width'));
  let h = Number(attr('height'));
  const vb = root.match(/viewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/i);
  if (vb && !(w && h)) {
    const [vw, vh] = [Number(vb[1]), Number(vb[2])];
    if (w && vw) h = (w * vh) / vw;
    else if (h && vh) w = (h * vw) / vh;
    else [w, h] = [vw, vh];
  }
  return w > 0 && h > 0 ? { width: Math.round(w), height: Math.round(h) } : null;
}
