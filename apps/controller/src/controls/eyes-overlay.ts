import type { AimStore } from './aim-store';

/** Degrees the stalks lean per radian turned in one update, and at most. */
const LEAN_GAIN = 220;
const MAX_LEAN = 16;

const stalk = (x: number, tip: number): string =>
  `<g class="ctl-stalk"><path d="M${x} 90 Q${x} 52 ${tip} 34" fill="none" stroke="#2b1b33" stroke-width="17" stroke-linecap="round"/>
<path d="M${x} 90 Q${x} 52 ${tip} 34" fill="none" stroke="#f2b59a" stroke-width="12" stroke-linecap="round"/>
<circle cx="${tip}" cy="32" r="15" fill="#fff" stroke="#2b1b33" stroke-width="3"/>
<circle cx="${tip}" cy="27" r="6" fill="#2b1b33"/></g>`;

/** The own snail's stalk tips and the top of its head, seen from just behind them. */
const HTML = `<svg viewBox="0 0 200 90" aria-hidden="true">
<path d="M30 90 Q100 52 170 90Z" fill="#f2b59a" stroke="#2b1b33" stroke-width="3"/>
${stalk(62, 36)}${stalk(138, 164)}</svg>`;

const CSS = `.ctl-eyes{display:none;position:fixed;left:50%;bottom:0;width:min(230px,56vw);transform:translateX(-50%);pointer-events:none;z-index:0}
.ctl.aiming .ctl-eyes{display:block}
.ctl-eyes svg{display:block;width:100%;transform-origin:50% 100%;transform:skewX(var(--lean,0deg));transition:transform .25s ease-out}
.ctl-stalk{transform-origin:50% 100%;transform-box:fill-box;animation:ctl-sway 2.6s ease-in-out infinite alternate}
.ctl-stalk+.ctl-stalk{animation-delay:-1.3s}
@keyframes ctl-sway{from{transform:rotate(-4deg)}to{transform:rotate(4deg)}}
@media (prefers-reduced-motion:reduce){.ctl-stalk{animation:none}.ctl-eyes svg{transition:none}}`;

/** Draws the stalks at the bottom edge while aiming; they trail the drag. Returns a disposer. */
export function wireEyesOverlay(root: HTMLElement, store: AimStore): () => void {
  const el = root.ownerDocument.createElement('div');
  el.className = 'ctl-eyes';
  el.innerHTML = `<style>${CSS}</style>${HTML}`;
  root.prepend(el);
  let facing: number | undefined;
  let settle: ReturnType<typeof setTimeout> | null = null;
  const off = store.subscribe((s) => {
    const next = s.aim?.facing;
    if (next === undefined || next === facing) return;
    const turned =
      facing === undefined ? 0 : Math.atan2(Math.sin(next - facing), Math.cos(next - facing));
    facing = next;
    const lean = Math.max(-MAX_LEAN, Math.min(MAX_LEAN, -turned * LEAN_GAIN));
    el.style.setProperty('--lean', `${lean}deg`);
    if (settle !== null) clearTimeout(settle);
    settle = setTimeout(() => el.style.setProperty('--lean', '0deg'), 120);
  });
  return () => {
    off();
    if (settle !== null) clearTimeout(settle);
    el.remove();
  };
}
