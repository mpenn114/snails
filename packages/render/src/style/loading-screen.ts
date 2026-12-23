/**
 * The branded loading screen shown while a match is built. The bar is moved with transforms and
 * the snail bobs with CSS, so both stay alive on the compositor while the main thread is busy.
 */

import { LOGO_CSS, logoSvg } from './logo.js';

/** Short hints, one at a time under the bar. */
export const LOADING_TIPS: readonly string[] = [
  'Craters stay: dig a bunker, or dig the ground out from under a rival.',
  'Water is deadly. A small nudge near the edge beats a big blast.',
  'Watch the wind before a long lob.',
  'Crates fall from the sky. Get there first.',
  'Research pays off: better shells arrive a few turns later.',
  'High ground gives you the longer shot.',
];

const TIP_MS = 3500;
const POLL_MS = 100;
/** The screen never outlives this, whatever the task does, ms. */
export const LOADING_LIMIT_MS = 15_000;
const FADE_MS = 400;

const CSS = `${LOGO_CSS}
.snl-load{position:fixed;inset:0;z-index:1000;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;padding:24px;box-sizing:border-box;touch-action:none;
  background:linear-gradient(165deg,#3a2f52,#2b2438 45%,#1e3a30);color:#fff6e4;font-family:var(--snl-font,system-ui);text-align:center;transition:opacity .35s}
.snl-load.done{opacity:0;pointer-events:none}
.snl-load .snl-logo{width:min(420px,76vw)}
.snl-load-bar{width:min(420px,70vw);height:14px;border-radius:9px;background:#1b1230;overflow:hidden;border:2px solid #fff6e4}
.snl-load-bar i{display:block;height:100%;background:#ff8a3d;transform-origin:left;transform:scaleX(0);transition:transform .4s ease-out}
.snl-load p{margin:0;max-width:34em;font-size:clamp(14px,2vw,24px);min-height:2.6em}
`;

/**
 * Covers `container` until `task` resolves. The bar follows `task.progress()` and creeps a little
 * while a stage (shader compiling) reports nothing. Returns a function that removes it at once.
 */
export function showLoadingScreen(
  container: HTMLElement,
  task: Promise<void> & { progress(): number },
): () => void {
  const doc = container.ownerDocument;
  // A rematch while the last one was still loading: only one screen at a time.
  container.querySelector('.snl-load')?.remove();
  const el = doc.createElement('div');
  el.className = 'snl-load';
  el.setAttribute('role', 'status');
  el.setAttribute('aria-label', 'Loading');
  el.innerHTML = `<style>${CSS}</style>${logoSvg()}<div class="snl-load-bar"><i></i></div><p></p>`;
  container.appendChild(el);
  const bar = el.querySelector('i') as HTMLElement;
  const tip = el.querySelector('p') as HTMLElement;
  let shown = 0;
  let ticks = 0;
  let index = Math.floor(Math.random() * LOADING_TIPS.length);
  tip.textContent = LOADING_TIPS[index] as string;
  const timer = setInterval(() => {
    shown = Math.min(0.97, Math.max(shown + 0.002, task.progress()));
    bar.style.transform = `scaleX(${shown})`;
    if (++ticks % (TIP_MS / POLL_MS) === 0) {
      tip.textContent = LOADING_TIPS[++index % LOADING_TIPS.length] as string;
    }
  }, POLL_MS);
  const remove = (): void => {
    clearInterval(timer);
    clearTimeout(limit);
    el.remove();
  };
  const leave = (): void => {
    bar.style.transform = 'scaleX(1)';
    el.classList.add('done');
    setTimeout(remove, FADE_MS);
  };
  const limit = setTimeout(leave, LOADING_LIMIT_MS);
  void task.then(leave, leave);
  return remove;
}
