import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import OverlayStage from '../components/OverlayStage';
import { api } from '../lib/api';
import { USERS } from '../lib/layers';
import { startPolling } from '../lib/resume';

const POLL_MS = 2500;

export default function Preview() {
  const user = (useParams().username || '').toLowerCase();
  const [config, setConfig] = useState(null);
  const [error, setError] = useState('');
  const [viewport, setViewport] = useState({ w: window.innerWidth, h: window.innerHeight });
  const updatedAt = useRef(0);

  useEffect(() => {
    document.documentElement.classList.add('overlay-mode');
    const onResize = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => {
      document.documentElement.classList.remove('overlay-mode');
      window.removeEventListener('resize', onResize);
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

  // contain: whole canvas visible, centred · cover: fills the screen, edges cropped · stretch: touches all four edges
  const { width, height, fit = 'contain' } = config.canvas;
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
