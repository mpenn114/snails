import * as THREE from 'three';
import type { MatchRenderer } from '../match-renderer.js';
import { iconSvg } from '../style/icons/index.js';

/** How long a bubble stays up (seconds). */
export const BUBBLE_SECONDS = 2.6;
/** Metres above a snail's feet where the bubble's tail points. */
const BUBBLE_HEIGHT = 2.6;

const CSS = `.snl-bubble{position:fixed;left:0;top:0;z-index:30;pointer-events:none;will-change:transform}
.snl-bubble>div{position:absolute;left:-32px;bottom:12px;width:64px;height:64px;padding:6px;box-sizing:border-box;border-radius:22px;background:#fff6e4;border:3px solid #2b2438;box-shadow:0 5px 0 rgba(0,0,0,.25);animation:snl-pop .35s cubic-bezier(.2,2,.4,1) both;display:flex;flex-direction:column}
.snl-bubble>div::after{content:'';position:absolute;left:23px;bottom:-9px;width:12px;height:12px;background:#fff6e4;border:solid #2b2438;border-width:0 3px 3px 0;transform:rotate(45deg)}
.snl-bubble small{position:absolute;left:50%;bottom:100%;transform:translateX(-50%);white-space:nowrap;margin-bottom:2px;padding:0 6px;border-radius:999px;background:#2b2438;color:#fff6e4;font:800 11px/16px var(--snl-font,sans-serif)}
@keyframes snl-pop{from{transform:scale(0) translateY(20px)}to{transform:scale(1) translateY(0)}}
@media (prefers-reduced-motion:reduce){.snl-bubble>div{animation:none}}`;

/** Speech bubbles with an emote icon that follow snails on screen. */
export interface EmoteBubbles {
  /** Pops `emote` over `snailId` (bottom of the screen when it cannot be seen). */
  show(key: string, snailId: string | undefined, emote: string, name?: string): void;
  dispose(): void;
}

interface Bubble {
  el: HTMLElement;
  snailId: string | undefined;
  left: number;
}

function bubbleElement(emote: string, name: string | undefined): HTMLElement {
  const el = document.createElement('div');
  el.className = 'snl-bubble';
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', `${name ?? 'A player'}: ${emote}`);
  el.innerHTML = `<div>${iconSvg(`emote:${emote}`)}<small></small></div>`;
  const label = el.querySelector('small') as HTMLElement;
  label.textContent = name ?? '';
  label.hidden = !name;
  return el;
}

/** Adds the bubble layer to a renderer; bubbles are DOM elements in `root`. */
export function mountEmoteBubbles(renderer: MatchRenderer, root: HTMLElement): EmoteBubbles {
  const style = document.createElement('style');
  style.textContent = CSS;
  root.append(style);
  const bubbles = new Map<string, Bubble>();
  const at = new THREE.Vector3();
  const place = (b: Bubble): void => {
    const camera = renderer.view?.camera;
    const mesh = b.snailId ? renderer.snailLayer?.get(b.snailId) : undefined;
    let x = window.innerWidth / 2;
    let y = window.innerHeight * 0.6;
    if (camera && mesh) {
      at.copy(mesh.group.position).y += BUBBLE_HEIGHT;
      at.project(camera);
      const margin = 40;
      if (at.z < 1) {
        x = ((at.x + 1) / 2) * window.innerWidth;
        y = ((1 - at.y) / 2) * window.innerHeight;
      }
      x = Math.min(window.innerWidth - margin, Math.max(margin, x));
      y = Math.min(window.innerHeight - margin, Math.max(100, y));
    }
    b.el.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`;
  };
  const remove = (key: string): void => {
    bubbles.get(key)?.el.remove();
    bubbles.delete(key);
  };
  const off = renderer.addLayer({
    name: 'emote-bubbles',
    updater: (dt) => {
      for (const [key, b] of bubbles) {
        b.left -= dt;
        if (b.left <= 0) remove(key);
        else place(b);
      }
    },
  });
  return {
    show(key, snailId, emote, name) {
      remove(key);
      const el = bubbleElement(emote, name);
      root.append(el);
      const b: Bubble = { el, snailId, left: BUBBLE_SECONDS };
      bubbles.set(key, b);
      place(b);
    },
    dispose() {
      off();
      for (const key of [...bubbles.keys()]) remove(key);
      style.remove();
    },
  };
}
