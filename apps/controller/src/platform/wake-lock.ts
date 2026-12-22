/** A held screen lock. */
interface Sentinel {
  release(): Promise<void>;
}

/** The slice of `navigator` used here. */
export interface WakeNavigator {
  wakeLock?: { request(type: 'screen'): Promise<Sentinel> };
}

/** The slice of `document` used here. */
export interface WakeDocument {
  readonly visibilityState: string;
  addEventListener(type: string, fn: () => void): void;
  removeEventListener(type: string, fn: () => void): void;
}

/**
 * Keeps the phone's screen on while the game is in front, so it does not sleep between turns.
 * The browser drops the lock whenever the page is hidden, and may refuse it before the first
 * touch, so it is asked for again on return and on each tap until held. Returns a disposer.
 */
export function keepScreenOn(
  doc: WakeDocument = document,
  nav: WakeNavigator = navigator as WakeNavigator,
): () => void {
  let held: Sentinel | null = null;
  let pending = false;
  let done = false;
  const ask = (): void => {
    if (done || pending || held || !nav.wakeLock || doc.visibilityState !== 'visible') return;
    pending = true;
    nav.wakeLock.request('screen').then(
      (s) => {
        pending = false;
        if (done) void s.release();
        else held = s;
      },
      () => {
        pending = false;
      },
    );
  };
  const onVisibility = (): void => {
    if (doc.visibilityState !== 'visible') held = null;
    else ask();
  };
  doc.addEventListener('visibilitychange', onVisibility);
  doc.addEventListener('pointerup', ask);
  ask();
  return () => {
    done = true;
    doc.removeEventListener('visibilitychange', onVisibility);
    doc.removeEventListener('pointerup', ask);
    void held?.release();
    held = null;
  };
}
