import { iconSvg } from '@snails/render';
import { saveCoach } from '../controls/coach-steps';
import type { CoachStorage } from '../controls/coach-steps';

/** Window event that opens the card (the help button and the settings panel). */
export const HOW_TO_EVENT = 'snails:show-tutorial';

const PICTURES = [
  { icon: 'ui:move', title: 'Walk', line: 'Drag the stick' },
  { icon: 'ui:aim', title: 'Aim', line: 'Tap Aim, then drag' },
  { icon: 'ui:fire', title: 'Fire', line: 'Set power, tap Fire' },
] as const;

/** Three pictures and a few words; styled by {@link HOW_TO_CSS}. */
export const HOW_TO_HTML = `<div class="howto">${PICTURES.map(
  (p) => `<figure>${iconSvg(p.icon)}<figcaption><b>${p.title}</b>${p.line}</figcaption></figure>`,
).join('')}</div>`;

/** Stylesheet of the three pictures. */
export const HOW_TO_CSS = `.howto{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.howto figure{margin:0;display:flex;flex-direction:column;align-items:center;gap:4px;text-align:center;font-size:var(--snl-text-s);line-height:1.2}
.howto svg{width:56px;height:56px}.howto b{display:block;font-size:var(--snl-text-m)}
@media (max-height:480px){.howto svg{width:30px;height:30px}.howto figure{gap:0;font-size:var(--snl-text-xs)}.howto b{font-size:var(--snl-text-s)}}`;

const CSS = `${HOW_TO_CSS}
.howto-pop{position:absolute;left:8px;right:8px;top:calc(env(safe-area-inset-top) + 72px);margin:auto;max-width:360px;padding:12px;
  border-radius:var(--snl-radius);background:var(--snl-paper);color:var(--snl-ink);font-family:var(--snl-font);pointer-events:auto;touch-action:manipulation;box-shadow:0 8px 24px rgba(0,0,0,.45)}
.howto-pop[hidden]{display:none}.howto-pop h2{margin:0 0 8px;font-size:var(--snl-text-l);text-align:center}
.howto-pop button{width:100%;min-height:48px;margin-top:10px;border:0;border-radius:var(--snl-radius);background:var(--snl-accent);color:var(--snl-ink);font:800 var(--snl-text-m) var(--snl-font)}`;

/**
 * Mounts the "How to play" pop-up. Opening it also brings the turn coaching back for the next
 * turn. Returns a disposer.
 */
export function mountHowTo(parent: HTMLElement, storage: CoachStorage | null): () => void {
  const el = Object.assign(document.createElement('div'), { className: 'howto-pop', hidden: true });
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', 'How to play');
  el.innerHTML = `<h2>How to play</h2>${HOW_TO_HTML}<button type="button">Got it</button>`;
  const style = Object.assign(document.createElement('style'), { textContent: CSS });
  parent.append(style, el);
  const open = (): void => {
    saveCoach(storage, null);
    el.hidden = false;
  };
  el.querySelector('button')?.addEventListener('click', () => (el.hidden = true));
  window.addEventListener(HOW_TO_EVENT, open);
  return () => {
    window.removeEventListener(HOW_TO_EVENT, open);
    el.remove();
    style.remove();
  };
}
