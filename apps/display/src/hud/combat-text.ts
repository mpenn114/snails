import type { Vec3 } from '@snails/core';
import { esc } from './text';

/** Kinds of floating text. */
export type CombatKind = 'damage' | 'heal' | 'splash' | 'miss' | 'tag';

/** A floating label anchored to a world point. */
export interface CombatItem {
  kind: CombatKind;
  text: string;
  /** Small caption above, e.g. "CRITICAL". */
  caption?: string;
  position: Vec3;
  /** Font size in vw. */
  size: number;
  critical?: boolean;
}

/** Lifetime of a label in seconds. */
export const COMBAT_LIFE = 2.2;

/** Font size (vw) for a damage number: bigger hits shout louder. */
export function damageSize(amount: number): number {
  return Math.min(6.4, 2.2 + Math.max(0, amount) * 0.07);
}

/** A function mapping world points to viewport pixels, or null when behind the camera. */
export type Projector = (p: Vec3) => { x: number; y: number } | null;

interface Live {
  el: HTMLElement;
  item: CombatItem;
  age: number;
  lane: number;
}

/** DOM labels re-projected from the 3D scene every frame. */
export function mountCombatText(root: HTMLElement): {
  add: (item: CombatItem) => void;
  update: (dt: number, project: Projector) => void;
  clear: () => void;
} {
  const layer = document.createElement('div');
  layer.className = 'combat';
  root.appendChild(layer);
  let live: Live[] = [];
  return {
    add: (item) => {
      const el = document.createElement('div');
      el.className = `ct ${item.kind}${item.critical ? ' critical' : ''}`;
      const cap = item.caption ? `<small>${esc(item.caption)}</small>` : '';
      el.innerHTML = `<span class="display" style="font-size:${item.size.toFixed(2)}vw">${cap}${esc(item.text)}</span>`;
      el.hidden = true;
      layer.appendChild(el);
      // Stack labels that would overlap on the same spot.
      const lane = live.filter(
        (l) =>
          l.age < 0.8 &&
          Math.hypot(l.item.position.x - item.position.x, l.item.position.z - item.position.z) <
            1.5,
      ).length;
      live.push({ el, item, age: 0, lane });
    },
    update: (dt, project) => {
      live = live.filter((l) => {
        l.age += dt;
        if (l.age >= COMBAT_LIFE) {
          l.el.remove();
          return false;
        }
        const p = project({ ...l.item.position, y: l.item.position.y + 1.3 });
        l.el.hidden = !p;
        if (!p) return true;
        const unit = window.innerWidth / 100;
        const rise = (1 - (1 - Math.min(1, l.age)) ** 3) * 2.6 * unit + l.lane * 3.6 * unit;
        const x = Math.min(window.innerWidth - 6 * unit, Math.max(6 * unit, p.x));
        const y = Math.min(window.innerHeight - 9 * unit, Math.max(17 * unit, p.y - rise));
        l.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
        l.el.style.opacity = String(Math.min(1, (COMBAT_LIFE - l.age) * 2.5));
        return true;
      });
    },
    clear: () => {
      for (const l of live) l.el.remove();
      live = [];
    },
  };
}
