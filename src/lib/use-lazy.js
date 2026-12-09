// Loads a component's code on first use, without Suspense. React.lazy inside nested Suspense could
// stay blank when the page re-rendered (web view resizes) while the code was still downloading;
// this plain effect-based loader has no such window. Failed downloads retry every 3 s.
import { useEffect, useState } from 'react';

const loaded = new Map(); // loader → component
const pending = new Map(); // loader → promise

function start(loader) {
  if (!pending.has(loader))
    pending.set(
      loader,
      loader().then((m) => {
        loaded.set(loader, m.default);
        return m.default;
      }),
    );
  return pending.get(loader);
}

// Start downloading now (no-op if already started or done).
export const preload = (loader) => void start(loader).catch(() => pending.delete(loader));

export function useLazy(loader) {
  const [Comp, setComp] = useState(() => loaded.get(loader) || null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (Comp) return undefined;
    let alive = true;
    let retry;
    start(loader).then(
      (c) => alive && setComp(() => c),
      () => {
        pending.delete(loader);
        if (alive) retry = setTimeout(() => setAttempt((a) => a + 1), 3000);
      },
    );
    return () => {
      alive = false;
      clearTimeout(retry);
    };
  }, [loader, Comp, attempt]);
  return Comp;
}
