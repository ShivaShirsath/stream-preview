// Field building blocks shared by every widget definition (lib/widgets.js, lib/widgets-extra.js).
import { FONTS } from './layers';

export const WEIGHTS = [400, 500, 600, 700, 800, 900].map((w) => [w, String(w)]);
export const ALIGN = [
  ['left', 'Left'],
  ['center', 'Center'],
  ['right', 'Right'],
];

// Shared text styling, used by every text-based widget.
export const textStyle = (k, over = {}) => ({
  font: 'Plus Jakarta Sans',
  fontSize: Math.round(48 * k),
  weight: 800,
  color: '#ffffff',
  align: 'center',
  shadow: true,
  bg: 'rgba(15,10,40,0.55)',
  ...over,
});
export const TEXT_FIELDS = [
  { section: 'Text style' },
  { key: 'font', label: 'Font', type: 'select', options: FONTS.map((f) => [f, f]) },
  { key: 'fontSize', label: 'Font size', type: 'number', min: 8, half: true },
  { key: 'weight', label: 'Weight', type: 'select', options: WEIGHTS, number: true, half: true },
  { key: 'color', label: 'Text colour', type: 'color', half: true },
  { key: 'align', label: 'Align', type: 'select', options: ALIGN, half: true },
  { key: 'shadow', label: 'Text shadow', type: 'toggle' },
  { key: 'bg', label: 'Background', type: 'colorOptional', fallback: 'rgba(15,10,40,0.55)' },
];
// TEXT_FIELDS without some keys, with optional label overrides: textFields(['align'], { fontSize: 'Biggest word' })
export const textFields = (without = [], labels = {}) =>
  TEXT_FIELDS.filter((f) => !without.includes(f.key)).map((f) => (labels[f.key] ? { ...f, label: labels[f.key] } : f));

export const YT_VIDEO_FIELD = {
  key: 'video',
  label: 'YouTube live URL (optional)',
  type: 'text',
  placeholder: 'Uses the stream URL from the left panel',
  hint: 'Leave empty to follow the overlay’s YouTube stream.',
};

export const SUPPORT_EVENTS = [
  ['super', 'Super Chats'],
  ['sticker', 'Super Stickers'],
  ['member', 'New members'],
  ['milestone', 'Member milestones'],
  ['gift', 'Gifted memberships'],
];
export const ALL_SUPPORT = { super: true, sticker: true, member: true, milestone: true, gift: true };

export const PALETTE = '#7c5cff, #ff5fa2, #ffcc33, #22d3ee, #34d399, #f97316';
const colorsIn = (s) =>
  String(s || '')
    .split(/[,\s]+/)
    .filter((c) => /^#[0-9a-f]{3,8}$/i.test(c));
export const parsePalette = (s, fallback = PALETTE) => {
  const list = colorsIn(s);
  if (list.length) return list;
  const backup = colorsIn(fallback);
  return backup.length ? backup : ['#ffffff'];
};
export const lines = (s) =>
  String(s || '')
    .split('\n')
    .map((x) => x.trim())
    .filter(Boolean);
