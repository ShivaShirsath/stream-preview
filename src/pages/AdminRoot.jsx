import { useCallback, useEffect, useState } from 'react';
import GlassScene from '../components/GlassScene';
import { session } from '../lib/api';
import Admin from './Admin';
import Login from './Login';
import '../styles/admin.css';

export default function AdminRoot() {
  const [user, setUser] = useState(() => (session.token ? session.user : null));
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
    <div className="admin-app">
      {/* WebGL backdrop; the login card is rendered as refractive glass */}
      <GlassScene />
      {user ? <Admin user={user} onLogout={logout} /> : <Login onLogin={setUser} />}
    </div>
  );
}
