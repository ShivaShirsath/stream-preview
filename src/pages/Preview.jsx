import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useParams } from 'react-router-dom';
import OverlayStage from '../components/OverlayStage';
import { api } from '../lib/api';
import { USERS } from '../lib/layers';
import { buildView, parseSelection, selectLayers } from '../lib/layer-view';
import { startPolling } from '../lib/resume';

// Config polling: quick while the overlay is being edited, gentler once it has been still for a
// while (every web view polls, so this halves the requests during a normal stream). The server
// side is shared through the CDN cache, see api/overlay/[user].js.
const POLL_FAST_MS = 2500;
const POLL_IDLE_MS = 5000;
const EDITING_MS = 10 * 60000;

// The visible size of the web view, whichever measurement the host browser keeps up to date.
const readViewport = () => ({
  w: Math.max(1, window.innerWidth || document.documentElement.clientWidth),
  h: Math.max(1, window.innerHeight || document.documentElement.clientHeight),
});

export default function Preview() {
  const user = (useParams().username || '').toLowerCase();
  const [config, setConfig] = useState(null);
  const [error, setError] = useState('');
  const [viewport, setViewport] = useState(readViewport);
  const updatedAt = useRef(0);
  const { search } = useLocation();
  // ?l=2 · ?layer=live-chat-1 · ?component=liveBadge … (see lib/layer-view.js)
  const sel = useMemo(() => parseSelection(search), [search]);

  useEffect(() => {
    document.documentElement.classList.add('overlay-mode');
    // Web views (Camo, OBS, phone apps) resize in different ways: watch all of them.
    const onResize = () => setViewport(readViewport());
    const ro = new ResizeObserver(onResize);
    ro.observe(document.documentElement);
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    window.visualViewport?.addEventListener('resize', onResize);
    return () => {
      document.documentElement.classList.remove('overlay-mode');
      ro.disconnect();
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
      window.visualViewport?.removeEventListener('resize', onResize);
    };
  }, []);

  useEffect(() => {
    if (!USERS.includes(user)) return undefined;
    // Never stalls: requests time out, and when the streaming app returns from the background
    // (or the page was frozen) a fresh poll runs immediately. See lib/resume.js.
    return startPolling(async (signal) => {
      try {
        const data = await api.overlay(user, updatedAt.current, signal);
        if (!data.unchanged) {
          updatedAt.current = data.updatedAt;
          setConfig(data);
        }
        setError('');
      } catch (err) {
        if (!err.aborted) setError(err.message);
      }
      return Date.now() - updatedAt.current < EDITING_MS ? POLL_FAST_MS : POLL_IDLE_MS;
    });
  }, [user]);

  // Tab title names what this page shows (handy with many web views / browser sources).
  useEffect(() => {
    if (!config) return;
    const names = sel.active ? selectLayers(config.layers, sel).map((l) => l.name) : [];
    document.title = `${user} · ${names.length ? names.join(', ') : sel.active ? 'no matching layer' : 'overlay'}`;
  }, [config, sel, user]);

  if (!USERS.includes(user)) return <div className="overlay-error">Unknown overlay “{user}”</div>;
  if (!config) return error ? <div className="overlay-error">{error}</div> : null;

  // Whole overlay: stretch (default) fills the view edge to edge · contain fits it whole · cover crops.
  // With a layer picked, that layer fills the view instead. ?mode=… overrides (lib/layer-view.js).
  const view = buildView(config, sel, viewport);
  if (view.empty) return null; // stays transparent on stream; the settings page lists valid links
  return (
    <div className="overlay-root">
      <div className="overlay-pos" style={view.offset}>
        <OverlayStage config={view.stage} scale={view.scale} />
      </div>
    </div>
  );
}
