import { useState } from 'react';
import GlassSurface from '../components/GlassSurface';
import Logo from '../components/Logo';
import { api, session } from '../lib/api';

export default function Login({ onLogin }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { user, token } = await api.login(username, password);
      session.set(user, token);
      onLogin(user);
    } catch (err) {
      setError(err.status === 401 ? 'Wrong username or password' : err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-wrap">
      <form className="mk-surface login-card" data-glass onSubmit={submit}><GlassSurface />
        <Logo size={64} />
        <h1>Stream Preview</h1>
        <p className="muted">Sign in to manage your stream overlay</p>
        <label className="mk-field field">
          <span>Username</span>
          <input className="mk-input" autoFocus autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="shiva" />
        </label>
        <label className="mk-field field">
          <span>Password</span>
          <input className="mk-input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
        </label>
        {error && <div className="mk-alert mk-alert--danger alert">{error}</div>}
        <button className="mk-btn mk-btn--primary mk-btn--block" data-glass data-glass-tint="#7c5cff" data-glass-tint-amount="0.62" disabled={busy || !username || !password}><GlassSurface />
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </div>
  );
}
