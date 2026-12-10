// /design: every morphkit style side by side, rendered live with the same components the app uses.
// Each specimen is its own [data-morph] scope (.mk-stage), so you can compare all 20 at once in
// light, dark or both, and click "Use" to apply one to this page (and the whole app).
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getDetails } from '@shivashirsath/morphkit/meta';
import StylePicker from '../components/StylePicker';
import { MORPHS, THEME_KEY, useMorph } from '../lib/theme';
import '../styles/design.css';

function Specimen({ morph, scheme, active, onUse }) {
  const [on, setOn] = useState(true);
  const [tab, setTab] = useState('live');
  const d = getDetails(morph.id);
  return (
    <article className="ds-spec">
      <div className="mk-stage ds-stage" data-morph={morph.id} data-mk-scheme={scheme}>
        <section className="mk-surface ds-panel">
          <header className="ds-panel-head">
            <span className="mk-avatar">{String(morph.no).padStart(2, '0')}</span>
            <div>
              <h3 className="mk-heading">{morph.name}</h3>
              <p className="mk-muted">{morph.tagline}</p>
            </div>
          </header>
          <div className="mk-tabs" role="group" aria-label="Sample tabs">
            {['live', 'chat', 'stats'].map((t) => (
              <button key={t} type="button" className="mk-tab" aria-pressed={tab === t} onClick={() => setTab(t)}>
                {t}
              </button>
            ))}
          </div>
          <label className="mk-field">
            <span>Stream title</span>
            <input className="mk-input" defaultValue="Friday night build" />
          </label>
          <div className="ds-row">
            <label className="mk-toggle">
              <input type="checkbox" checked={on} onChange={(e) => setOn(e.target.checked)} />
              <span className="mk-toggle__track">
                <span className="mk-toggle__thumb" />
              </span>
              Live
            </label>
            <label className="mk-option">
              <input className="mk-check" type="checkbox" defaultChecked /> Chat
            </label>
            <span className="mk-badge">4.2k</span>
          </div>
          <input className="mk-range" type="range" defaultValue={62} aria-label="Volume" />
          <progress className="mk-progress" value={68} max={100} />
          <div className="mk-card ds-card">
            <span className="mk-chip">🎉 New member</span>
            <span className="mk-muted">just now</span>
          </div>
          <div className="ds-row">
            <button type="button" className="mk-btn mk-btn--sm">
              Cancel
            </button>
            <button type="button" className="mk-btn mk-btn--sm mk-btn--primary" onClick={() => onUse(morph.id)}>
              {active ? '✓ In use' : 'Use this'}
            </button>
          </div>
        </section>
      </div>
      <details className="ds-notes">
        <summary>Traits &amp; guidance</summary>
        <p>{d.description}</p>
        <p>
          <b>Best for:</b> {d.bestFor.join(', ')}
        </p>
        <p>
          <b>Avoid:</b> {d.avoid.join(', ')}
        </p>
        <p>
          <b>Accessibility:</b> {d.a11y}
        </p>
        <p>
          <b>GPU cost:</b> {d.cost} · <b>Traits:</b> {d.traits.join(' · ')}
        </p>
      </details>
    </article>
  );
}

export default function Design() {
  const theme = useMorph({ storageKey: THEME_KEY });
  const [view, setView] = useState('light');
  useEffect(() => {
    document.title = 'morphkit · 20 styles side by side';
  }, []);
  const schemes = view === 'both' ? ['light', 'dark'] : [view];
  return (
    <div className="mk-app ds-page" {...theme.attrs}>
      <header className="mk-surface mk-no-fold ds-head">
        <div>
          <h1 className="mk-heading">20 morphs, one token contract</h1>
          <p className="mk-muted">
            Every specimen below is live and built from the same <code className="mk-code">@shivashirsath/morphkit</code> classes as the studio. Hover them: some follow the light.
          </p>
        </div>
        <nav className="ds-actions">
          <div className="mk-tabs" role="group" aria-label="Specimen scheme">
            {[
              ['light', 'Light'],
              ['dark', 'Dark'],
              ['both', 'Both'],
            ].map(([v, t]) => (
              <button key={v} type="button" className="mk-tab" aria-pressed={view === v} onClick={() => setView(v)}>
                {t}
              </button>
            ))}
          </div>
          <StylePicker theme={theme} />
          <Link className="mk-btn mk-btn--sm" to="/admin">
            Studio
          </Link>
        </nav>
      </header>
      <main className={`ds-grid ${view === 'both' ? 'is-both' : ''}`}>
        {MORPHS.map((m) => (
          <div key={m.id} className="ds-pair">
            {schemes.map((s) => (
              <Specimen key={s} morph={m} scheme={s} active={theme.morph === m.id} onUse={(morph) => theme.set({ morph })} />
            ))}
          </div>
        ))}
      </main>
    </div>
  );
}
