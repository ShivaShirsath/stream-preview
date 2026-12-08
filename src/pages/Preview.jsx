import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import OverlayStage from '../components/OverlayStage';
import { api } from '../lib/api';
import { USERS } from '../lib/layers';
import { startPolling } from '../lib/resume';

const POLL_MS = 2500;
const MODES = ['stretch', 'contain', 'cover'];
const urlMode = new URLSearchParams(window.location.search).get('mode');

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
      return POLL_MS;
    });
  }, [user]);

  if (!USERS.includes(user)) return <div className="overlay-error">Unknown overlay “{user}”</div>;
  if (!config) return error ? <div className="overlay-error">{error}</div> : null;

  // stretch (default): fills the whole view, touching all four edges · contain: whole canvas visible,
  // centred · cover: fills the view with the edges cropped. ?mode=… in the URL overrides the saved one.
  const { width, height } = config.canvas;
  const fit = MODES.includes(urlMode) ? urlMode : MODES.includes(config.canvas.mode) ? config.canvas.mode : 'stretch';
  let sx = viewport.w / width;
  let sy = viewport.h / height;
  if (fit === 'contain') sx = sy = Math.min(sx, sy);
  else if (fit === 'cover') sx = sy = Math.max(sx, sy);
  const offset = { left: (viewport.w - width * sx) / 2, top: (viewport.h - height * sy) / 2 };
  return (
    <div className="overlay-root">
      <div className="overlay-pos" style={offset}>
        <OverlayStage config={config} scale={fit === 'stretch' ? { x: sx, y: sy } : sx} />
      </div>
    </div>
  );
}
