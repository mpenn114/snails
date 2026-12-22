import {
  between,
  count,
  dustSkirt,
  embers,
  fireball,
  puff,
  smokeColumn,
  sparkShower,
  splats,
  throwDebris,
  type Burst,
} from './burst-parts.js';
import type { Recipe } from './burst-recipes.js';
import { PUFF_KIND } from './cloud-puffs.js';
import type { WeaponVfx } from './weapon-vfx.js';

function colours(p: WeaponVfx): number[] {
  return p.debrisColours?.map((c) => c.colour) ?? [p.tint];
}

/** A crisp green snap: tumbling leaves and a little sap. */
export const leaf: Recipe = (b, p, g) => {
  const greens = colours(p);
  dustSkirt(b, g.dust, 0.6);
  smokeColumn(b, { colour: p.tint, end: 0xd8f8a8, amount: 0.45, linger: 0.55, alpha: 0.8 });
  const leaves = { kind: 'paper', colours: greens, speed: 0.95, life: 2 } as const;
  throwDebris(b, { ...leaves, amount: 22 + b.radius * 7, size: 0.16 });
  sparkShower(b, { colours: greens, amount: 0.6, gain: 1.1, width: 1.6, speed: 0.6 });
};

/** A cracking husk: fire, splinters and spiny shell thrown far. */
export const nut: Recipe = (b, p, g) => {
  const husk = colours(p);
  fireball(b, p.tint, 0.75);
  dustSkirt(b, g.dust);
  smokeColumn(b, { colour: 0x6a5238, end: 0xc4b098, amount: 0.75, glow: 0.7 });
  sparkShower(b, { colours: [0xffd060, 0xfff0b0], amount: 0.9, speed: 1.15 });
  const splinters = { kind: 'crystal', colours: husk, speed: 1.15, life: 1.6 } as const;
  throwDebris(b, { ...splinters, amount: 10 + b.radius * 5, size: 0.11 });
  throwDebris(b, { kind: 'clod', colours: husk, amount: 6 + b.radius * 3, size: 0.13 });
  throwDebris(b, {
    kind: 'clod',
    colours: [g.soil, g.deepSoil],
    amount: 6 + b.radius * 3,
    size: 0.15,
  });
};

/** A yolk-bright blast with flying eggshell. */
export const egg: Recipe = (b, p, g) => {
  const yolk = colours(p);
  fireball(b, p.tint, 1.15);
  dustSkirt(b, g.dust);
  smokeColumn(b, { colour: 0x8a7458, end: 0xf4ecd8, amount: 0.9, glow: 0.8 });
  sparkShower(b, { colours: yolk, amount: 1.2 });
  embers(b, [0xffc83d, 0xffe27a]);
  const shell = { kind: 'clod', colours: [0xfff6e4, 0xf0e4c8], speed: 1.1 } as const;
  throwDebris(b, { ...shell, amount: 10 + b.radius * 4, size: 0.13 });
  const gobs = { kind: 'blob', colours: [0xffb81c, 0xffd84a] } as const;
  throwDebris(b, { ...gobs, amount: 5 + b.radius * 3, size: 0.14 });
  splats(b, [0xffc21c, 0xffe27a], 4 + b.radius, 2);
};

/** A violent sneeze: choking red clouds that hang and drift, full of flakes. */
export const pepper: Recipe = (b, p) => {
  const flakes = colours(p);
  const cloud = { colour: p.tint, end: 0xf4b070, alpha: 0.88, spread: 1.45 };
  fireball(b, 0xe86a18, 0.35);
  smokeColumn(b, { ...cloud, amount: 1.4, linger: 1.15 });
  dustSkirt(b, 0xf0905a, 1.1);
  sparkShower(b, { colours: flakes, amount: 1.3, gain: 1.2, width: 1.3, speed: 0.85 });
  const seeds = { kind: 'blob', colours: [0xffe0a0, 0xd8452a], speed: 1.1 } as const;
  throwDebris(b, { ...seeds, amount: 10 + b.radius * 5, size: 0.07 });
};

/** Glittering swirls of motes, leaving a soft violet mist. */
export const magic: Recipe = (b, p) => {
  const motes = colours(p);
  const R = b.radius;
  const n = count(b, 30 + R * 12);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 6;
    const out = R * (0.3 + (i / n) * 0.9);
    const speed = R * 3.2;
    b.sparks.emit({
      x: b.x + Math.cos(a) * out,
      y: b.y + (i / n) * R * 1.6,
      z: b.z + Math.sin(a) * out,
      vx: -Math.sin(a) * speed,
      vy: between(b, 0.6, 2.2),
      vz: Math.cos(a) * speed,
      life: between(b, 0.5, 1.2),
      width: 0.05 + 0.02 * R,
      trail: 0.1,
      gravity: -0.5,
      drag: 3,
      colour: motes[i % motes.length] ?? p.tint,
      gain: 2,
      flicker: 0.5,
    });
  }
  mistBloom(b, p.tint);
  embers(b, motes, 2);
};

/** A few soft glowing clouds. */
function mistBloom(b: Burst, colour: number): void {
  const R = b.radius;
  for (let i = 0; i < count(b, 7); i++) {
    const a = b.random() * Math.PI * 2;
    puff(b, {
      x: b.x + Math.cos(a) * R * 0.3,
      y: b.y + R * between(b, 0.1, 0.8),
      z: b.z + Math.sin(a) * R * 0.3,
      vx: Math.cos(a) * R,
      vy: R * 0.5,
      vz: Math.sin(a) * R,
      from: R * 0.2,
      to: R * between(b, 0.45, 0.7),
      life: between(b, 0.6, 1.1),
      drag: 3,
      gravity: -0.6,
      colour,
      colourEnd: 0xf0c8ff,
      alpha: 0.7,
      kind: PUFF_KIND.mist,
    });
  }
}
