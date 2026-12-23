import type { AimStore } from './aim-store';

const SEEN_KEY = 'snails.dragHint';
/** How long the hint stays up when nothing dismisses it (ms). */
const SHOW_MS = 8000;

const CSS = `.ctl-draghint{position:absolute;z-index:6;left:50%;top:calc(76px + env(safe-area-inset-top));transform:translateX(-50%);
  padding:8px 16px;border-radius:999px;background:var(--snl-accent);color:var(--snl-ink);font:800 var(--snl-text-sm) var(--snl-font);
  white-space:nowrap;box-shadow:0 4px 12px rgba(0,0,0,.35);pointer-events:none}`;

/** Where "already seen" is remembered. */
export type HintStorage = Pick<Storage, 'getItem' | 'setItem'>;

/**
 * Once per phone, at the first turn, says how to aim. It goes after a while or as soon as the
 * player has aimed. Returns a disposer.
 */
export function wireDragHint(
  root: HTMLElement,
  store: AimStore,
  storage: HintStorage | null,
): () => void {
  let note: HTMLElement | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let done = storage?.getItem(SEEN_KEY) === '1';
  const hide = (): void => {
    if (timer !== null) clearTimeout(timer);
    note?.remove();
    note = null;
  };
  const off = store.subscribe((s) => {
    if (note && (!s.myTurn || s.aim)) return hide();
    if (done || !s.myTurn) return;
    done = true;
    storage?.setItem(SEEN_KEY, '1');
    note = root.ownerDocument.createElement('div');
    note.className = 'ctl-draghint';
    note.setAttribute('role', 'status');
    const style = root.ownerDocument.createElement('style');
    style.textContent = CSS;
    const text = root.ownerDocument.createElement('span');
    text.textContent = 'Tap Aim, then drag anywhere to aim';
    note.append(style, text);
    root.append(note);
    timer = setTimeout(hide, SHOW_MS);
  });
  return () => {
    off();
    hide();
  };
}
