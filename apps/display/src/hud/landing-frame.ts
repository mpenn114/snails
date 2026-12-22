import { INSET_RECT } from '@snails/render';

/** The frame and caption around the landing inset; returns a show/hide switch. */
export function mountLandingFrame(root: HTMLElement): (shown: boolean) => void {
  const el = document.createElement('div');
  el.hidden = true;
  const { x, y, w, h } = INSET_RECT;
  el.style.cssText =
    `position:fixed;left:${x * 100}%;top:${y * 100}%;width:${w * 100}%;height:${h * 100}%;` +
    'box-sizing:border-box;border:.35vw solid var(--snl-paper);border-radius:.4vw;' +
    'box-shadow:0 0 0 .25vw var(--snl-ink),0 .8vw 2vw rgba(0,0,0,.5);pointer-events:none;z-index:3';
  const label = document.createElement('span');
  label.textContent = 'Landing';
  label.style.cssText =
    'position:absolute;left:0;top:0;padding:.2vw .8vw;font:900 1.1vw var(--snl-font);' +
    'background:var(--snl-ink);color:var(--snl-paper);text-transform:uppercase';
  el.appendChild(label);
  root.appendChild(el);
  return (shown) => void (el.hidden = !shown);
}
