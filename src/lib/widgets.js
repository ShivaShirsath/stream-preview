// Widget catalogue. Each widget declares its group, default size, default settings and the fields
// the studio shows for it; the inspector is generated from `fields`, so adding a widget is one entry
// here plus a renderer in components/Widgets.jsx.
import { FONTS, LAYER_TYPES, createLayer, uid } from './layers';

const WEIGHTS = [400, 500, 600, 700, 800, 900].map((w) => [w, String(w)]);
const ALIGN = [
  ['left', 'Left'],
  ['center', 'Center'],
  ['right', 'Right'],
];

// Shared text styling, used by every text-based widget.
const textStyle = (k, over = {}) => ({
  font: 'Plus Jakarta Sans',
  fontSize: Math.round(48 * k),
  weight: 800,
  color: '#ffffff',
  align: 'center',
  shadow: true,
  bg: 'rgba(15,10,40,0.55)',
  ...over,
});
const TEXT_FIELDS = [
  { section: 'Text style' },
  { key: 'font', label: 'Font', type: 'select', options: FONTS.map((f) => [f, f]) },
  { key: 'fontSize', label: 'Font size', type: 'number', min: 8, half: true },
  { key: 'weight', label: 'Weight', type: 'select', options: WEIGHTS, number: true, half: true },
  { key: 'color', label: 'Text colour', type: 'color', half: true },
  { key: 'align', label: 'Align', type: 'select', options: ALIGN, half: true },
  { key: 'shadow', label: 'Text shadow', type: 'toggle' },
  { key: 'bg', label: 'Background', type: 'colorOptional', fallback: 'rgba(15,10,40,0.55)' },
];

const YT_VIDEO_FIELD = {
  key: 'video',
  label: 'YouTube live URL (optional)',
  type: 'text',
  placeholder: 'Uses the stream URL from the left panel',
  hint: 'Leave empty to follow the overlay’s YouTube stream.',
};

const SUPPORT_EVENTS = [
  ['super', 'Super Chats'],
  ['sticker', 'Super Stickers'],
  ['member', 'New members'],
  ['milestone', 'Member milestones'],
  ['gift', 'Gifted memberships'],
];

// Group order in the "Add layer" panel.
export const GROUPS = ['Basics', 'Time & text', 'YouTube live'];

export const WIDGETS = {
  shape: {
    label: 'Shape / frame',
    icon: '🟪',
    group: 'Basics',
    desc: 'Rectangles, circles, gradients, glass panels and camera frames.',
    box: ({ k }) => ({ w: Math.round(600 * k), h: Math.round(400 * k) }),
    defaults: ({ k }) => ({
      shape: 'rect',
      fill: '#7c5cff',
      fill2: '#ff5fa2',
      gradient: true,
      angle: 135,
      fillOpacity: 0.85,
      borderWidth: 0,
      borderColor: '#ffffff',
      glass: false,
      glow: false,
      radius: Math.round(32 * k),
    }),
    fields: [
      { key: 'shape', label: 'Shape', type: 'select', options: [['rect', 'Rectangle'], ['circle', 'Circle / ellipse'], ['pill', 'Pill'], ['frame', 'Frame (border only)']] },
      { key: 'fill', label: 'Colour', type: 'color', half: true },
      { key: 'fill2', label: 'Gradient to', type: 'color', half: true },
      { key: 'gradient', label: 'Gradient', type: 'toggle' },
      { key: 'angle', label: 'Gradient angle', type: 'range', min: 0, max: 360, step: 5, unit: '°' },
      { key: 'fillOpacity', label: 'Fill opacity', type: 'range', min: 0, max: 1, step: 0.05, percent: true },
      { key: 'borderWidth', label: 'Border width', type: 'number', min: 0, half: true },
      { key: 'borderColor', label: 'Border colour', type: 'color', half: true },
      { key: 'glass', label: 'Frosted glass (blurs what is behind)', type: 'toggle' },
      { key: 'glow', label: 'Neon glow', type: 'toggle' },
    ],
  },
  video: {
    label: 'Video',
    icon: '🎞️',
    group: 'Basics',
    desc: 'MP4 or WebM (WebM keeps transparency). Loops silently by default.',
    box: ({ k }) => ({ w: Math.round(640 * k), h: Math.round(360 * k) }),
    defaults: () => ({ src: '', loop: true, muted: true, fit: 'cover' }),
    fields: [
      { key: 'src', label: 'Video URL', type: 'media', accept: 'video/mp4,video/webm', placeholder: 'https://…/clip.webm' },
      { key: 'fit', label: 'Fit', type: 'select', options: [['cover', 'Cover (crop)'], ['contain', 'Contain'], ['fill', 'Stretch']] },
      { key: 'loop', label: 'Loop', type: 'toggle' },
      { key: 'muted', label: 'Muted (needed for autoplay in most apps)', type: 'toggle' },
    ],
  },
  web: {
    label: 'Web page',
    icon: '🌐',
    group: 'Basics',
    desc: 'Embed any page or third-party widget URL (StreamElements, Streamlabs, polls…).',
    box: ({ k }) => ({ w: Math.round(800 * k), h: Math.round(600 * k) }),
    defaults: () => ({ url: '', zoom: 1 }),
    fields: [
      { key: 'url', label: 'Page URL', type: 'text', placeholder: 'https://…', hint: 'Transparent pages stay transparent. Some sites refuse to be embedded.' },
      { key: 'zoom', label: 'Zoom', type: 'range', min: 0.25, max: 4, step: 0.05, unit: '×' },
    ],
  },
  clock: {
    label: 'Clock',
    icon: '🕒',
    group: 'Time & text',
    desc: 'Current time and date in any time zone.',
    box: ({ k }) => ({ w: Math.round(520 * k), h: Math.round(130 * k) }),
    defaults: ({ k }) => ({ hour24: false, seconds: true, showDate: false, timeZone: '', ...textStyle(k, { fontSize: Math.round(64 * k) }) }),
    fields: [
      { key: 'hour24', label: '24-hour clock', type: 'toggle' },
      { key: 'seconds', label: 'Show seconds', type: 'toggle' },
      { key: 'showDate', label: 'Show date', type: 'toggle' },
      { key: 'timeZone', label: 'Time zone', type: 'text', placeholder: 'Local time (e.g. Asia/Kolkata)', hint: 'IANA name like Asia/Kolkata or America/New_York. Empty = the viewer device’s time.' },
      ...TEXT_FIELDS,
    ],
  },
  timer: {
    label: 'Countdown / timer',
    icon: '⏳',
    group: 'Time & text',
    desc: 'Count down to a time (“Starting in…”) or count up (“Live for…”).',
    box: ({ k }) => ({ w: Math.round(700 * k), h: Math.round(150 * k) }),
    defaults: ({ k }) => ({
      mode: 'countdown',
      target: new Date(Date.now() + 10 * 60000).toISOString(),
      label: 'Starting in',
      endText: 'We’re live! 🎉',
      ...textStyle(k, { fontSize: Math.round(64 * k) }),
    }),
    fields: [
      { key: 'mode', label: 'Mode', type: 'select', options: [['countdown', 'Count down to the time below'], ['countup', 'Count up from the time below'], ['uptime', 'Stream uptime (from YouTube)']] },
      { key: 'target', label: 'Time', type: 'datetime', hint: 'Your local time.', hideIf: (l) => l.mode === 'uptime' },
      { key: 'label', label: 'Label', type: 'text', placeholder: 'Starting in' },
      { key: 'endText', label: 'Text when the countdown ends', type: 'text', hideIf: (l) => l.mode !== 'countdown' },
      { ...YT_VIDEO_FIELD, hideIf: (l) => l.mode !== 'uptime' },
      ...TEXT_FIELDS,
    ],
  },
  ticker: {
    label: 'Scrolling ticker',
    icon: '📰',
    group: 'Time & text',
    desc: 'News-style ticker that scrolls your messages across the screen.',
    box: ({ W, k }) => ({ x: 0, w: W, h: Math.round(100 * k) }),
    defaults: ({ k }) => ({
      items: 'Welcome to the stream! 👋\nDon’t forget to like and subscribe ❤️\nFollow @yourhandle everywhere',
      separator: '✦',
      speed: Math.round(160 * k),
      direction: 'left',
      ...textStyle(k, { fontSize: Math.round(44 * k), weight: 700, bg: 'rgba(15,10,40,0.7)' }),
    }),
    fields: [
      { key: 'items', label: 'Messages (one per line)', type: 'textarea', rows: 4 },
      { key: 'separator', label: 'Separator', type: 'text', half: true },
      { key: 'speed', label: 'Speed (px/s)', type: 'number', min: 10, half: true },
      { key: 'direction', label: 'Direction', type: 'select', options: [['left', 'Right → left'], ['right', 'Left → right']] },
      ...TEXT_FIELDS,
    ],
  },
  socials: {
    label: 'Social handles',
    icon: '📣',
    group: 'Time & text',
    desc: 'Rotates through your social accounts with platform icons.',
    box: ({ k }) => ({ w: Math.round(640 * k), h: Math.round(120 * k) }),
    defaults: ({ k }) => ({
      items: 'youtube: @yourchannel\ninstagram: @yourhandle\nx: @yourhandle\ndiscord: discord.gg/yourserver',
      interval: 4,
      ...textStyle(k, { fontSize: Math.round(48 * k), weight: 700 }),
    }),
    fields: [
      {
        key: 'items',
        label: 'Accounts (platform: handle, one per line)',
        type: 'textarea',
        rows: 5,
        hint: 'Platforms: youtube, instagram, x, twitter, tiktok, facebook, twitch, discord, threads, snapchat, website.',
      },
      { key: 'interval', label: 'Seconds per account', type: 'number', min: 1 },
      ...TEXT_FIELDS,
    ],
  },
  alerts: {
    label: 'Alert box',
    icon: '🔔',
    group: 'YouTube live',
    desc: 'Pop-up alerts for Super Chats, Super Stickers, new members, milestones and gifts.',
    box: ({ W, H, k }) => ({ x: Math.round((W - 900 * k) / 2), y: Math.round(H * 0.3), w: Math.round(900 * k), h: Math.round(520 * k) }),
    defaults: ({ k }) => ({
      video: '',
      events: { super: true, sticker: true, member: true, milestone: true, gift: true },
      image: 'https://fonts.gstatic.com/s/e/notoemoji/latest/1f389/512.gif',
      sound: '',
      volume: 0.7,
      duration: 7,
      showMessage: true,
      accent: '#ffcc33',
      tplSuper: '{name} sent {amount}!',
      tplMember: 'Welcome {name} to the members! 🎉',
      tplMilestone: '{name} has been a member for {months} months!',
      tplGift: '{name} gifted {count} memberships! 🎁',
      testAt: 0,
      ...textStyle(k, { fontSize: Math.round(56 * k), bg: '' }),
    }),
    fields: [
      YT_VIDEO_FIELD,
      { key: 'events', label: 'Show alerts for', type: 'checks', options: SUPPORT_EVENTS },
      { key: 'image', label: 'Image / GIF', type: 'media', accept: 'image/*', placeholder: 'https://…/alert.gif' },
      { key: 'sound', label: 'Sound (MP3/OGG/WAV)', type: 'media', accept: 'audio/*', placeholder: 'https://…/ding.mp3', hint: 'Some apps block sound until the page is tapped.' },
      { key: 'volume', label: 'Volume', type: 'range', min: 0, max: 1, step: 0.05, percent: true },
      { key: 'duration', label: 'Seconds on screen', type: 'number', min: 2, half: true },
      { key: 'accent', label: 'Name colour', type: 'color', half: true },
      { key: 'showMessage', label: 'Show the viewer’s message', type: 'toggle' },
      { section: 'Messages', hint: 'Use {name}, {amount}, {months}, {count}, {level}.' },
      { key: 'tplSuper', label: 'Super Chat / Sticker', type: 'text' },
      { key: 'tplMember', label: 'New member', type: 'text' },
      { key: 'tplMilestone', label: 'Member milestone', type: 'text' },
      { key: 'tplGift', label: 'Gifted memberships', type: 'text' },
      { type: 'action', label: '▶ Send a test alert to the stream', patch: () => ({ testAt: Date.now() }), hint: 'Plays on every open overlay within a few seconds.' },
      ...TEXT_FIELDS,
    ],
  },
  events: {
    label: 'Recent events',
    icon: '🧾',
    group: 'YouTube live',
    desc: 'A running list of your latest supporters.',
    box: ({ k }) => ({ w: Math.round(620 * k), h: Math.round(520 * k) }),
    defaults: ({ k }) => ({
      video: '',
      events: { super: true, sticker: true, member: true, milestone: true, gift: true },
      max: 6,
      title: 'Recent supporters',
      ...textStyle(k, { fontSize: Math.round(36 * k), weight: 700, align: 'left' }),
    }),
    fields: [
      YT_VIDEO_FIELD,
      { key: 'title', label: 'Title (empty = none)', type: 'text' },
      { key: 'events', label: 'Include', type: 'checks', options: SUPPORT_EVENTS },
      { key: 'max', label: 'Rows', type: 'number', min: 1, max: 20 },
      ...TEXT_FIELDS,
    ],
  },
  goal: {
    label: 'Goal bar',
    icon: '🎯',
    group: 'YouTube live',
    desc: 'Progress towards a subscriber, like, viewer, member, Super Chat or custom goal.',
    box: ({ W, k }) => ({ x: Math.round(W * 0.08), w: Math.round(W * 0.84), h: Math.round(150 * k) }),
    defaults: ({ k }) => ({
      video: '',
      source: 'likes',
      title: 'Like goal',
      current: 0,
      target: 1000,
      showNumbers: true,
      barColor: '#7c5cff',
      barColor2: '#ff5fa2',
      track: 'rgba(255,255,255,0.18)',
      ...textStyle(k, { fontSize: Math.round(40 * k), weight: 800, bg: '' }),
    }),
    fields: [
      {
        key: 'source',
        label: 'Counts',
        type: 'select',
        options: [
          ['likes', 'Likes on the stream'],
          ['subscribers', 'Channel subscribers'],
          ['viewers', 'Concurrent viewers'],
          ['members', 'New members (since the overlay opened)'],
          ['supers', 'Super Chats (count, since the overlay opened)'],
          ['manual', 'Manual number'],
        ],
      },
      { key: 'title', label: 'Title', type: 'text' },
      { key: 'current', label: 'Current', type: 'number', min: 0, half: true, hideIf: (l) => l.source !== 'manual' },
      { key: 'target', label: 'Target', type: 'number', min: 1, half: true },
      { ...YT_VIDEO_FIELD, hideIf: (l) => l.source === 'manual' },
      { key: 'showNumbers', label: 'Show numbers', type: 'toggle' },
      { key: 'barColor', label: 'Bar colour', type: 'color', half: true },
      { key: 'barColor2', label: 'Bar gradient to', type: 'color', half: true },
      ...TEXT_FIELDS,
    ],
  },
  stat: {
    label: 'Stat label',
    icon: '📊',
    group: 'YouTube live',
    desc: 'Live viewers, likes, subscribers, views, latest member, top Super Chat…',
    box: ({ k }) => ({ w: Math.round(520 * k), h: Math.round(110 * k) }),
    defaults: ({ k }) => ({ video: '', metric: 'viewers', prefix: '👀 ', suffix: ' watching', ...textStyle(k, { fontSize: Math.round(44 * k) }) }),
    fields: [
      {
        key: 'metric',
        label: 'Shows',
        type: 'select',
        options: [
          ['viewers', 'Viewers watching now'],
          ['likes', 'Likes'],
          ['subscribers', 'Subscribers'],
          ['views', 'Total views'],
          ['uptime', 'Stream uptime'],
          ['latestMember', 'Latest member'],
          ['latestSuper', 'Latest Super Chat'],
          ['topSuper', 'Top Super Chat (since the overlay opened)'],
          ['chatters', 'People who chatted (since the overlay opened)'],
          ['messages', 'Chat messages (since the overlay opened)'],
        ],
      },
      { key: 'prefix', label: 'Before', type: 'text', half: true },
      { key: 'suffix', label: 'After', type: 'text', half: true },
      YT_VIDEO_FIELD,
      ...TEXT_FIELDS,
    ],
  },
  poll: {
    label: 'Chat poll',
    icon: '🗳️',
    group: 'YouTube live',
    desc: 'Viewers vote by typing an option number in chat; bars update live.',
    box: ({ k }) => ({ w: Math.round(760 * k), h: Math.round(560 * k) }),
    defaults: ({ k }) => ({
      video: '',
      question: 'What should we play next?',
      options: 'Option one\nOption two\nOption three',
      hint: 'Type 1, 2 or 3 in chat to vote',
      barColor: '#7c5cff',
      startedAt: 0,
      ...textStyle(k, { fontSize: Math.round(38 * k), weight: 700, align: 'left' }),
    }),
    fields: [
      YT_VIDEO_FIELD,
      { key: 'question', label: 'Question', type: 'text' },
      { key: 'options', label: 'Options (one per line, up to 9)', type: 'textarea', rows: 4 },
      { key: 'hint', label: 'Hint under the question', type: 'text' },
      { key: 'barColor', label: 'Bar colour', type: 'color' },
      { type: 'action', label: '↺ Start a new poll (reset votes)', patch: () => ({ startedAt: Date.now() }), hint: 'Votes count from this moment. One vote per viewer; their latest vote wins.' },
      ...TEXT_FIELDS,
    ],
  },
  leaderboard: {
    label: 'Top chatters',
    icon: '🏆',
    group: 'YouTube live',
    desc: 'Leaderboard of the most active chatters or biggest supporters this stream.',
    box: ({ k }) => ({ w: Math.round(600 * k), h: Math.round(480 * k) }),
    defaults: ({ k }) => ({ video: '', metric: 'messages', title: 'Top chatters', max: 5, ...textStyle(k, { fontSize: Math.round(36 * k), weight: 700, align: 'left' }) }),
    fields: [
      YT_VIDEO_FIELD,
      { key: 'metric', label: 'Rank by', type: 'select', options: [['messages', 'Messages sent'], ['supers', 'Super Chats sent']] },
      { key: 'title', label: 'Title', type: 'text' },
      { key: 'max', label: 'Rows', type: 'number', min: 1, max: 20 },
      ...TEXT_FIELDS,
    ],
  },
  emojiwall: {
    label: 'Emoji wall',
    icon: '🎊',
    group: 'YouTube live',
    desc: 'Emojis from chat (including YouTube’s own) float up across the screen.',
    box: ({ W, H }) => ({ x: 0, y: 0, w: W, h: H }),
    defaults: ({ k }) => ({ video: '', size: Math.round(96 * k), duration: 5, maxOnScreen: 40, burst: 1 }),
    fields: [
      YT_VIDEO_FIELD,
      { key: 'size', label: 'Emoji size (px)', type: 'number', min: 16, half: true },
      { key: 'duration', label: 'Seconds to float up', type: 'number', min: 1, half: true },
      { key: 'maxOnScreen', label: 'Max on screen', type: 'number', min: 1, half: true },
      { key: 'burst', label: 'Copies per emoji', type: 'number', min: 1, max: 5, half: true },
    ],
  },
};

// Every layer type the studio can add, grouped: the original four plus the widgets.
export const ALL_TYPES = {
  image: { ...LAYER_TYPES.image, group: 'Basics', desc: 'PNG, GIF, WebP, AVIF. Upload or paste a URL.' },
  svg: { ...LAYER_TYPES.svg, group: 'Basics', desc: 'Animated SVG code, drawn safely as an image.' },
  text: { ...LAYER_TYPES.text, group: 'Time & text', desc: 'Banners and lower thirds.' },
  chat: { ...LAYER_TYPES.chat, group: 'YouTube live', desc: 'Styled transparent YouTube live chat with emojis.' },
  ...WIDGETS,
};

export const typeInfo = (type) => ALL_TYPES[type] || { label: type, icon: '▫️' };

export function createAnyLayer(type, canvas, count) {
  const w = WIDGETS[type];
  if (!w) return createLayer(type, canvas, count);
  const { width: W, height: H } = canvas;
  const ctx = { W, H, k: Math.min(W, H) / 1080 };
  const box = { w: Math.round(400 * ctx.k), h: Math.round(300 * ctx.k), ...w.box(ctx) };
  // Centre horizontally unless the widget chose a spot; drop new layers near the top third.
  const x = box.x ?? Math.round((W - box.w) / 2);
  const y = box.y ?? Math.round(H * 0.12 + (count % 5) * 40 * ctx.k);
  return {
    id: uid(),
    type,
    name: `${w.label} ${count + 1}`,
    visible: true,
    rotation: 0,
    opacity: 1,
    radius: 0,
    anim: { enter: 'fade', loop: 'none', duration: 0.8, delay: 0, loopDuration: 3 },
    ...w.defaults(ctx),
    x,
    y,
    w: box.w,
    h: box.h,
  };
}
