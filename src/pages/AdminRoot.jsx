import { useCallback, useState } from 'react';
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
  return (
    <div className="admin-app">
      <div className="bg-blobs" aria-hidden>
        <span />
        <span />
        <span />
      </div>
      {user ? <Admin user={user} onLogout={logout} /> : <Login onLogin={setUser} />}
    </div>
  );
}
