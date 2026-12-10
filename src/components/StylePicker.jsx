import { useId } from 'react';
import { MorphPicker } from '../lib/theme';

/*
 * "🎨 Style" button + popover with all 20 morphs as live swatches and the light/dark/auto switch.
 * Native popover API: top layer, light dismiss and Esc for free, no positioning library.
 * `theme` comes from useMorph(); `onPick` gets the full { morph, scheme } after every change.
 */
export default function StylePicker({ theme, onPick, label = true }) {
  const id = `style-${useId().replace(/[^a-z0-9]/gi, '')}`;
  const pick = (patch) => {
    const next = { morph: patch.morph ?? theme.morph, scheme: patch.scheme ?? theme.scheme };
    theme.set(next);
    onPick?.(next);
  };
  return (
    <>
      <button type="button" className="mk-btn mk-btn--sm style-btn" popoverTarget={id} title="Change the look of the app" aria-haspopup="dialog">
        🎨{label && <span className="style-btn-name">{theme.info?.name}</span>}
      </button>
      <div id={id} popover="auto" className="mk-menu style-pop" role="dialog" aria-label="App style">
        <div className="style-pop-head">
          <div>
            <strong>{theme.info?.name}</strong>
            <span className="mk-muted"> · {theme.info?.tagline}</span>
          </div>
          <a className="mk-link" href="/design" target="_blank" rel="noreferrer">
            Compare all side by side ↗
          </a>
        </div>
        <MorphPicker value={theme} onChange={pick} />
      </div>
    </>
  );
}
