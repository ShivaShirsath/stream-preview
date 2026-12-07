import { useState } from 'react';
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
      <form className="glass login-card" onSubmit={submit}>
        <Logo size={64} />
        <h1>Stream Preview</h1>
        <p className="muted">Sign in to manage your stream overlay</p>
        <label className="field">
          <span>Username</span>
          <input className="clay-input" autoFocus autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="shiva" />
        </label>
        <label className="field">
          <span>Password</span>
          <input className="clay-input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
        </label>
        {error && <div className="alert">{error}</div>}
        <button className="clay-btn primary block" disabled={busy || !username || !password}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </div>
  );
}
