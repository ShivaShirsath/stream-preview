import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import BgBlobs from '../components/BgBlobs';
import Logo from '../components/Logo';
import { ENTER_ANIMATIONS, LOOP_ANIMATIONS, USERS } from '../lib/layers';
import '../styles/admin.css';
import '../styles/home.css';

const REPO = 'https://github.com/ShivaShirsath/stream-preview';

const STEPS = [
  ['Design', 'Sign in to the admin studio and lay out layers on a 1080p (or 720p, 1440p, vertical) canvas. Drag, resize, rotate, animate.'],
  ['Autosave', 'Every edit is saved automatically to Vercel Blob, so there is no publish button to forget.'],
  ['Go live', 'Add your /<name>/preview link as a Browser Source in OBS or Streamlabs. It is transparent and checks for changes every 2.5 s, so edits show up on stream within seconds.'],
];

const WIDGETS = [
  ['🖼️', 'Image / GIF', 'PNG, JPEG, GIF, APNG, WebP, AVIF. Paste a URL or upload up to 25 MB straight to Blob storage. Transparency is kept.'],
  ['✨', 'Animated SVG', 'Paste or upload SVG with CSS/SMIL animation. It is drawn as an image, so animations play but scripts never run.'],
  ['🔤', 'Text', 'Banners and lower thirds with your choice of font, weight, colour, alignment, drop shadow and background.'],
  ['💬', 'YouTube live chat', 'Styled, transparent chat (glass cards, clay bubbles or minimal) with avatars, MOD/member badges and auto-hide. Or use the zero-setup YouTube embed.'],
];

const STACK = [
  ['React 19 + Vite 8', 'Single-page app with React Router 7. The admin studio is lazy-loaded, so the overlay page stays small.'],
  ['Vercel Functions', '/api/login, /api/admin/overlay, /api/overlay/:user, /api/upload and /api/chat.'],
  ['Vercel Blob', 'Stores each user’s overlay config and uploaded assets.'],
  ['Runtime Cache + memo', 'Overlay reads come from cache, with a 3 s per-instance memo, so OBS polling never hammers Blob.'],
  ['Signed sessions', 'HMAC-signed tokens that last 7 days. Accounts and secrets stay on the server and never reach the browser.'],
  ['Shared chat poller', 'One YouTube API call per video every 10 s, shared by all overlays. About 9k quota units for a 5-hour stream.'],
];

// From `git log`. Every commit is co-authored by Claude Opus 5.5 via Claude Code.
const COMMITS = [
  ['f01f1d3', '16:08', 'Scaffold Stream Preview (React + Vite) with Vercel config', 'Project skeleton, Vite config, Vercel framework settings, README.'],
  ['a46cbff', '16:08', 'Add API: login, per-user overlay config, uploads, YouTube chat proxy', 'Six serverless functions: auth, Blob + Runtime Cache storage, client uploads, chat proxy.'],
  ['6994474', '16:08', 'Add overlay renderer, /:username/preview page and glass/clay admin studio', 'About 2,400 lines: the canvas editor, inspectors, layer renderer, chat layer and both themes.'],
  ['c107cba', '16:12', 'Fix vercel dev rewrites and guard admin load against clobbering edits', 'Found while running it locally. A late load could overwrite edits you had just made.'],
  ['aaebd1b', '16:26', 'Harden for long streams: shared YouTube chat poller and config read memo', 'Reworked for 5-hour streams: request coalescing, dedupe, quota back-off.'],
  ['766fbb6', '17:04', 'Keep chat batches in chronological order', 'A one-line fix to message ordering.'],
];

function ForkRibbon() {
  return (
    <a className="fork-ribbon" href={`${REPO}/fork`} target="_blank" rel="noreferrer" aria-label="Fork this repository on GitHub">
      <span>
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden fill="currentColor">
          <path d="M5 5.372v.878c0 .414.336.75.75.75h4.5a.75.75 0 0 0 .75-.75v-.878a2.25 2.25 0 1 1 1.5 0v.878a2.25 2.25 0 0 1-2.25 2.25h-1.5v2.128a2.251 2.251 0 1 1-1.5 0V8.5h-1.5A2.25 2.25 0 0 1 3.5 6.25v-.878a2.25 2.25 0 1 1 1.5 0ZM5 3.25a.75.75 0 1 0-1.5 0 .75.75 0 0 0 1.5 0Zm6.75.75a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5Zm-3 8.75a.75.75 0 1 0-1.5 0 .75.75 0 0 0 1.5 0Z" />
        </svg>
        Fork me on GitHub
      </span>
    </a>
  );
}

export default function Home() {
  const origin = window.location.origin;

  useEffect(() => {
    document.title = 'Stream Preview: live overlays for OBS';
  }, []);

  return (
    <div className="admin-app home">
      <BgBlobs />
      <ForkRibbon />

      <main className="home-main">
        <header className="hero">
          <Logo size={96} className="hero-logo" />
          <p className="eyebrow">
            <span className="dot live" /> Browser-source overlays
          </p>
          <h1>Stream Preview</h1>
          <p className="lede">
            Build a transparent overlay for your stream in the browser. Paste one link into OBS, then keep editing while you are live,
            with no scene reloads.
          </p>
          <div className="btn-row hero-cta">
            <Link className="clay-btn primary" to="/admin">
              Open admin studio →
            </Link>
            <a className="clay-btn" href={REPO} target="_blank" rel="noreferrer">
              View source
            </a>
          </div>
        </header>

        <section className="glass card">
          <h2>Who can use the admin panel</h2>
          <p className="muted">
            Three accounts can currently sign in. Each person edits only their own overlay, and accounts are set on the server, so
            there is no sign-up. The preview links are public, read-only and transparent, ready to use as an OBS Browser Source.
          </p>
          <ul className="user-list">
            {USERS.map((u) => {
              const path = `/${u}/preview`;
              return (
                <li key={u} className="clay user-row">
                  <span className="avatar">{u[0].toUpperCase()}</span>
                  <span className="user-name">{u[0].toUpperCase() + u.slice(1)}</span>
                  <a className="preview-link clay-inset" href={path} target="_blank" rel="noreferrer">
                    {origin}
                    {path}
                  </a>
                  <a className="clay-btn sm" href={path} target="_blank" rel="noreferrer">
                    Open preview ↗
                  </a>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="glass card">
          <h2>How it works</h2>
          <ol className="steps">
            {STEPS.map(([title, body], i) => (
              <li key={title} className="clay step">
                <span className="step-num">{i + 1}</span>
                <h3>{title}</h3>
                <p className="muted">{body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="glass card">
          <h2>Widgets</h2>
          <div className="grid-cards">
            {WIDGETS.map(([icon, title, body]) => (
              <div key={title} className="clay feature">
                <span className="feature-icon">{icon}</span>
                <h3>{title}</h3>
                <p className="muted">{body}</p>
              </div>
            ))}
          </div>
          <p className="muted note">
            Every layer has position, size, rotation, opacity and corner radius, plus {ENTER_ANIMATIONS.length - 1} enter animations (
            {ENTER_ANIMATIONS.slice(1, 5)
              .map(([, l]) => l.toLowerCase())
              .join(', ')}
            , …) and {LOOP_ANIMATIONS.length - 1} loop animations ({LOOP_ANIMATIONS.slice(1)
              .map(([, l]) => l.toLowerCase())
              .join(', ')}
            ).
          </p>
        </section>

        <section className="glass card">
          <h2>Under the hood</h2>
          <div className="grid-cards">
            {STACK.map(([title, body]) => (
              <div key={title} className="clay feature compact">
                <h3>{title}</h3>
                <p className="muted">{body}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="glass card">
          <h2>Built with AI</h2>
          <p className="muted">
            The whole app was written in a session with <strong>Claude Code</strong>, Anthropic’s agentic coding tool, running{' '}
            <strong>Claude Opus 5.5</strong>. Every commit in the history is co-authored by Claude. The first three commits came out of one
            build pass. The later ones are fixes and hardening that turned up while running the app.
          </p>
          <div className="stats">
            <div className="clay stat">
              <b>~1 hr</b>
              <span>first commit to last</span>
            </div>
            <div className="clay stat">
              <b>6</b>
              <span>commits, all AI co-authored</span>
            </div>
            <div className="clay stat">
              <b>~2,750</b>
              <span>lines across 18 source files</span>
            </div>
          </div>
          <ol className="timeline">
            {COMMITS.map(([hash, time, title, body]) => (
              <li key={hash}>
                <span className="tl-dot" />
                <div>
                  <div className="tl-head">
                    <a className="hash" href={`${REPO}/commit/${hash}`} target="_blank" rel="noreferrer">
                      {hash}
                    </a>
                    <span className="muted">{time} IST · 7 Dec 2026</span>
                  </div>
                  <h3>{title}</h3>
                  <p className="muted">{body}</p>
                </div>
              </li>
            ))}
            <li>
              <span className="tl-dot" />
              <div>
                <div className="tl-head">
                  <span className="hash">next</span>
                </div>
                <h3>This landing page</h3>
                <p className="muted">Claude read the code and the git log, then wrote this page.</p>
              </div>
            </li>
          </ol>
        </section>

        <section className="glass card fork-card">
          <div>
            <h2>Run your own</h2>
            <p className="muted">
              Fork the repo, run <code>npm i</code>, then <code>npx vercel dev</code>. Create a Blob store with{' '}
              <code>vercel blob create-store</code> and set <code>AUTH_SECRET</code>. <code>YOUTUBE_API_KEY</code> is optional and turns
              on styled chat.
            </p>
          </div>
          <a className="clay-btn primary" href={`${REPO}/fork`} target="_blank" rel="noreferrer">
            Fork on GitHub
          </a>
        </section>

        <footer className="home-footer muted">Stream Preview · React + Vite on Vercel · Built with Claude Code</footer>
      </main>
    </div>
  );
}
