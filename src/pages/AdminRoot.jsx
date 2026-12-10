import { useCallback, useEffect, useState } from 'react';
import GlassScene from '../components/GlassScene';
import { session } from '../lib/api';
import { THEME_KEY, useMorph } from '../lib/theme';
import Admin from './Admin';
import Login from './Login';
import '../styles/admin.css';

export default function AdminRoot() {
  const [user, setUser] = useState(() => (session.token ? session.user : null));
  // Studio style (morphkit): remembered on this device and saved with the overlay (config.ui).
  const theme = useMorph({ storageKey: THEME_KEY });
  const logout = useCallback(() => {
    session.clear();
    setUser(null);
  }, []);
  // Installable as its own PWA ("Stream Preview Studio", scoped to /admin).
  useEffect(() => {
    const link = document.querySelector('link[rel="manifest"]');
    const prevHref = link?.getAttribute('href');
    const prevTitle = document.title;
    link?.setAttribute('href', '/admin.webmanifest');
    document.title = 'Stream Preview Studio';
    return () => {
      if (link && prevHref) link.setAttribute('href', prevHref);
      document.title = prevTitle;
    };
  }, []);

  return (
    <div className="admin-app mk-app" {...theme.attrs}>
      {/* Liquid morph: WebGL backdrop + refractive glass for every [data-glass] panel */}
      {theme.morph === 'liquid' && <GlassScene scheme={theme.scheme} />}
      {user ? <Admin user={user} onLogout={logout} theme={theme} /> : <Login onLogin={setUser} />}
    </div>
  );
}
