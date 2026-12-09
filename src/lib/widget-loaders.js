// Code for layer types, downloaded on demand (see lib/use-lazy.js). OverlayStage starts every
// download the current layers need at once, instead of one after another.
export const loadChat = () => import('../components/ChatLayer');
export const loadWidgets = () => import('../components/Widgets');
export const loadExtra = () => import('../components/WidgetsExtra');

// Widget types drawn by components/Widgets.jsx itself; any other widget lives in WidgetsExtra.jsx.
export const CORE_WIDGETS = new Set(['shape', 'video', 'web', 'clock', 'timer', 'ticker', 'socials', 'alerts', 'events', 'goal', 'stat', 'poll', 'leaderboard', 'emojiwall']);
const BUILT_IN = new Set(['image', 'svg', 'text']);

export function loadersFor(types) {
  const out = new Set();
  for (const t of types) {
    if (BUILT_IN.has(t)) continue;
    if (t === 'chat') out.add(loadChat);
    else {
      out.add(loadWidgets);
      if (!CORE_WIDGETS.has(t)) out.add(loadExtra);
    }
  }
  return [...out];
}
