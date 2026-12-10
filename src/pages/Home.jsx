import { useEffect, useId, useState } from 'react';
import { Link } from 'react-router-dom';
import ForkRibbon from '../components/ForkRibbon';
import GlassScene from '../components/GlassScene';
import GlassSurface from '../components/GlassSurface';
import Logo from '../components/Logo';
import StylePicker from '../components/StylePicker';
import timeline from '../data/timeline.json';
import { ENTER_ANIMATIONS, LOOP_ANIMATIONS, USERS } from '../lib/layers';
import { ALL_TYPES, GROUPS } from '../lib/widgets';
import { THEME_KEY, useMorph } from '../lib/theme';
import '../styles/admin.css';
import '../styles/home.css';

const REPO = 'https://github.com/ShivaShirsath/stream-preview';

const STEPS = [
  ['Design', 'Sign in to the admin studio and lay out widgets on a vertical 4K canvas (or 1080p, 4K, square, custom). Drag, resize, rotate, animate.'],
  ['Autosave', 'Every edit is saved automatically to Vercel Blob, so there is no publish button to forget.'],
  ['Go live', 'Add your /<name>/preview link as a web overlay in Camo Studio, or a Browser Source in OBS. It fills the whole view, stays transparent and picks up edits within seconds.'],
];

// Every layer type, straight from the studio's catalogue (lib/widgets.js), grouped like the studio.
const WIDGET_GROUPS = GROUPS.map((g) => [g, Object.values(ALL_TYPES).filter((t) => t.group === g)]);
const WIDGET_COUNT = Object.keys(ALL_TYPES).length;

const STACK = [
  ['React 19 + Vite 8', 'Single-page app with React Router 7. The studio and this page are lazy-loaded, so the overlay page stays small.'],
  ['Vercel Functions', '/api/login, /api/admin/overlay, /api/overlay/:user, /api/upload and /api/chat.'],
  ['Vercel Blob', 'Stores each user’s overlay config and uploaded assets.'],
  ['Runtime Cache + memo', 'Overlay reads come from cache with a 3 s per-instance memo, so OBS polling never hammers Blob.'],
  ['Signed sessions', 'HMAC-signed 7-day tokens. Accounts and secrets stay on the server.'],
  ['WebGL glass', 'One fragment shader paints the backdrop and refracts it through every glass panel on this page.'],
  ['PWA', 'The site and the admin studio each install as an app. The service worker never touches the API or overlays.'],
  ['Shared chat poller', 'One YouTube API call per video every 10 s, shared by all overlays.'],
];

const ist = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const { totals, commits } = timeline;
const spanMin = Math.max(1, Math.round((Date.parse(totals.lastAt) - Date.parse(totals.firstAt)) / 60000));
const span = spanMin >= 60 ? `${Math.floor(spanMin / 60)} h ${spanMin % 60} m` : `${spanMin} m`;

const SECTIONS = [
  {
    id: 'how',
    icon: '🧭',
    title: 'How it works',
    hint: 'Design → autosave → go live',
    body: (
      <ol className="steps">
        {STEPS.map(([title, text], i) => (
          <li key={title} className="mk-surface glass-card step" data-glass>
            <GlassSurface />
            <span className="step-num">{i + 1}</span>
            <h3>{title}</h3>
            <p className="muted">{text}</p>
          </li>
        ))}
      </ol>
    ),
  },
  {
    id: 'widgets',
    icon: '🧩',
    title: 'Widgets',
    hint: `${WIDGET_COUNT} widgets: alerts, giveaways, subathon timer, scenes, chat…`,
    body: (
      <>
        {WIDGET_GROUPS.map(([group, list]) => (
          <div key={group} className="widget-group">
            <p className="details-label">{group}</p>
            <div className="grid-cards">
              {list.map((t) => (
                <div key={t.label} className="mk-surface glass-card feature" data-glass>
                  <GlassSurface />
                  <span className="feature-icon">{t.icon}</span>
                  <h3>{t.label}</h3>
                  <p className="muted">{t.desc}</p>
                </div>
              ))}
            </div>
          </div>
        ))}
        <p className="muted note">
          Every layer has position, size, rotation, opacity and corner radius, plus {ENTER_ANIMATIONS.length - 1} enter and{' '}
          {LOOP_ANIMATIONS.length - 1} loop animations ({LOOP_ANIMATIONS.slice(1).map(([, l]) => l.toLowerCase()).join(', ')}).
        </p>
      </>
    ),
  },
  {
    id: 'stack',
    icon: '⚙️',
    title: 'Under the hood',
    hint: 'React, Vercel Functions, Blob, WebGL',
    body: (
      <div className="grid-cards">
        {STACK.map(([title, text]) => (
          <div key={title} className="mk-surface glass-card feature compact" data-glass>
            <GlassSurface />
            <h3>{title}</h3>
            <p className="muted">{text}</p>
          </div>
        ))}
      </div>
    ),
  },
  {
    id: 'ai',
    icon: '🤖',
    title: 'Built with AI',
    hint: `${totals.aiCommits}/${totals.commits} commits by Claude Code`,
    // Summary stays fixed at the top of the section; only the commit log scrolls.
    split: true,
    body: (
      <>
        <div className="ai-head">
        <p className="muted">
          This app was written with <strong>Claude Code</strong>, Anthropic’s agentic coding tool, running <strong>Claude Opus 5.5</strong>.
          Everything below comes straight from <code>git log</code>: each commit is co-authored by Claude.
        </p>
        <div className="stats">
          <div className="mk-raised stat">
            <b>{span}</b>
            <span>first commit to last</span>
          </div>
          <div className="mk-raised stat">
            <b>
              {totals.aiCommits}/{totals.commits}
            </b>
            <span>commits AI co-authored</span>
          </div>
          <div className="mk-raised stat">
            <b>{totals.insertions.toLocaleString('en-IN')}</b>
            <span>lines added (no lockfile)</span>
          </div>
        </div>
        </div>
        <div className="timeline-well">
        <ol className="timeline">
          {commits.map((c) => (
            <li key={c.hash}>
              <span className="tl-dot" />
              <div>
                <div className="tl-head">
                  <a className="hash" href={`${REPO}/commit/${c.hash}`} target="_blank" rel="noreferrer">
                    {c.hash}
                  </a>
                  <span className="muted">
                    {ist.format(new Date(c.date))} IST · +{c.insertions} −{c.deletions}
                  </span>
                  {c.ai && <span className="ai-chip">Claude</span>}
                </div>
                <h3>{c.subject}</h3>
                {c.summary && <p className="muted">{c.summary}</p>}
              </div>
            </li>
          ))}
        </ol>
        </div>
      </>
    ),
  },
  {
    id: 'run',
    icon: '🍴',
    title: 'Run your own',
    hint: 'Fork, npm i, vercel dev',
    body: (
      <div className="run-own">
        <ol className="run-steps">
          <li>
            Fork the repo and run <code>npm i</code>
          </li>
          <li>
            Create a Blob store: <code>vercel blob create-store</code>
          </li>
          <li>
            Set <code>AUTH_SECRET</code> (and optionally <code>YOUTUBE_API_KEY</code> for styled chat)
          </li>
          <li>
            Start it: <code>npx vercel dev</code>
          </li>
        </ol>
        <a className="mk-btn mk-btn--primary" data-glass data-glass-tint="#24292f" data-glass-tint-amount="0.7" href={`${REPO}/fork`} target="_blank" rel="noreferrer"><GlassSurface />
          Fork on GitHub
        </a>
      </div>
    ),
  },
];

// Accordion: one section open at a time; clicking the open one closes it.
function Accordion({ sections }) {
  const [open, setOpen] = useState(sections[0].id);
  const uid = useId();
  return sections.map((s) => {
    const isOpen = open === s.id;
    const btnId = `${uid}-${s.id}-btn`;
    const panelId = `${uid}-${s.id}-panel`;
    return (
      <div key={s.id} className={`acc-item${isOpen ? ' open' : ''}`}>
        <h2 className="acc-heading">
          {/* Each header is a liquid glass pill; the open one gets a soft white tint */}
          <button
            id={btnId}
            type="button"
            aria-expanded={isOpen}
            aria-controls={panelId}
            onClick={() => setOpen(isOpen ? null : s.id)}
            data-glass
            data-glass-tint={isOpen ? '#ffffff' : undefined}
            data-glass-tint-amount="0.22"
          >
            <GlassSurface />
            <span className="acc-icon" aria-hidden>
              {s.icon}
            </span>
            <span className="acc-title">
              {s.title}
              <small>{s.hint}</small>
            </span>
            <span className="acc-chevron" aria-hidden />
          </button>
        </h2>
        <div id={panelId} role="region" aria-labelledby={btnId} className={`acc-body${s.split ? ' split' : ''}`} hidden={!isOpen}>
          {s.body}
        </div>
      </div>
    );
  });
}

export default function Home() {
  const origin = window.location.origin;
  const theme = useMorph({ storageKey: THEME_KEY }); // same style as the studio

  useEffect(() => {
    document.title = 'Stream Preview: live overlays for OBS';
  }, []);

  return (
    <div className="admin-app home mk-app" {...theme.attrs}>
      {/* Liquid morph: WebGL backdrop + lensing for every [data-glass] element */}
      {theme.morph === 'liquid' && <GlassScene scheme={theme.scheme} />}
      <ForkRibbon repo={REPO} />

      {/* Fits one screen: the page never scrolls, the panels inside do */}
      <div className="home-shell">
        <aside className="home-side">
          <header className="hero">
            <div className="hero-top">
              <Logo size={72} className="hero-logo" />
              <p className="eyebrow">
                <span className="dot live" /> Browser-source overlays
              </p>
            </div>
            <h1>Stream Preview</h1>
            <p className="lede">Build a transparent overlay in the browser, paste one link into OBS, and keep editing while you are live.</p>
            <div className="btn-row hero-cta">
              {/* Liquid glass capsules: tinted for the primary action, clear for the secondary */}
              <Link className="mk-btn mk-btn--primary" data-glass data-glass-tint="#7c5cff" data-glass-tint-amount="0.62" to="/admin"><GlassSurface />
                Open admin studio →
              </Link>
              <a className="mk-btn" data-glass href={REPO} target="_blank" rel="noreferrer"><GlassSurface />
                View source
              </a>
              <StylePicker theme={theme} />
            </div>
          </header>

          <section className="mk-surface users-card" data-glass aria-labelledby="users-h"><GlassSurface />
            <h2 id="users-h">Admin panel access</h2>
            <p className="muted">Each person edits only their own overlay. Preview links are public, read-only and transparent.</p>
            <ul className="user-list">
              {USERS.map((u) => {
                const path = `/${u}/preview`;
                return (
                  <li key={u} className="user-row">
                    <span className="avatar">{u[0].toUpperCase()}</span>
                    <span className="user-meta">
                      <span className="user-name">{u[0].toUpperCase() + u.slice(1)}</span>
                      <a className="preview-link" href={path} target="_blank" rel="noreferrer">
                        {origin.replace(/^https?:\/\//, '')}
                        {path}
                      </a>
                    </span>
                    <a className="mk-btn mk-btn--sm" data-glass href={path} target="_blank" rel="noreferrer" aria-label={`Open ${u}'s preview`}><GlassSurface />
                      Preview ↗
                    </a>
                  </li>
                );
              })}
            </ul>
          </section>

          <footer className="home-footer muted">React + Vite on Vercel · Built with Claude Code</footer>
        </aside>

        <main className="home-details">
          <p className="details-label">About this project</p>
          <section className="mk-surface accordion" data-glass aria-label="Project details"><GlassSurface />
            <Accordion sections={SECTIONS} />
          </section>
        </main>
      </div>
    </div>
  );
}
