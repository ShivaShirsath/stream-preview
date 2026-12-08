// Calls `onResume` when an overlay page comes back to life: the streaming app returned from the
// background, the tab became visible again, the network came back, or the page was frozen.
//
// Mobile streaming apps (and browsers) pause their web views while in the background: timers stop
// and requests can hang mid-flight. Nothing can run while paused, but the moment the page wakes up
// we resync instead of waiting on a request that will never finish.
const FROZEN_GAP_MS = 4000;

export function onResume(onResumeCb) {
  const fire = () => onResumeCb();
  const onVisible = () => document.visibilityState === 'visible' && onResumeCb();

  // Watchdog: a 1 s interval that suddenly sees a multi-second gap means the page was paused.
  let last = Date.now();
  const watchdog = setInterval(() => {
    const now = Date.now();
    if (now - last > FROZEN_GAP_MS) onResumeCb();
    last = now;
  }, 1000);

  document.addEventListener('visibilitychange', onVisible);
  document.addEventListener('resume', fire); // Page Lifecycle API (Chrome / Android web views)
  window.addEventListener('pageshow', fire);
  window.addEventListener('online', fire);
  return () => {
    clearInterval(watchdog);
    document.removeEventListener('visibilitychange', onVisible);
    document.removeEventListener('resume', fire);
    window.removeEventListener('pageshow', fire);
    window.removeEventListener('online', fire);
  };
}

// A polling loop that never stalls: each request has a time limit, only one runs at a time, and
// on resume the in-flight request is abandoned and a fresh one starts right away.
//   run(signal) does one poll and returns the delay in ms until the next one.
export function startPolling(run) {
  let stopped = false;
  let timer;
  let controller = null;
  let again = false;

  const tick = async () => {
    if (stopped) return;
    if (controller) {
      // A request is in flight (possibly hung across a pause): drop it and poll again at once.
      again = true;
      controller.abort();
      return;
    }
    clearTimeout(timer);
    controller = new AbortController();
    let delay = 5000;
    try {
      delay = await run(controller.signal);
    } catch {
      /* run() handles its own errors; keep the loop alive regardless */
    }
    controller = null;
    if (stopped) return;
    timer = setTimeout(tick, again ? 0 : delay);
    again = false;
  };

  tick();
  const off = onResume(tick);
  return () => {
    stopped = true;
    clearTimeout(timer);
    controller?.abort();
    off();
  };
}
