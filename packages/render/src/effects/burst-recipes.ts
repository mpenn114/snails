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
import { egg, leaf, magic, nut, pepper } from './burst-recipes-extra.js';
import { PUFF_KIND } from './cloud-puffs.js';
import type { BurstStyle, WeaponVfx } from './weapon-vfx.js';

/** Ground colours the debris and dust are tinted with. */
export interface GroundColours {
  grass: number;
  soil: number;
  deepSoil: number;
  rock: number;
  dust: number;
}

export type Recipe = (b: Burst, p: WeaponVfx, g: GroundColours) => void;

const EMBERS = [0xff9a2a, 0xffc24a, 0xff5a1a];

/** Torn earth and turf in the map's own colours, plus a few grey stones. */
function soilClods(b: Burst, g: GroundColours, amount = 1): void {
  const R = b.radius;
  const base = (14 + R * 9) * amount;
  const earth = [g.soil, g.soil, g.deepSoil];
  throwDebris(b, { kind: 'clod', colours: earth, amount: base * 0.62, size: 0.17 });
  throwDebris(b, { kind: 'clod', colours: [g.grass], amount: base * 0.25, size: 0.15 });
  throwDebris(b, { kind: 'clod', colours: [g.rock], amount: base * 0.13, size: 0.11, speed: 1.2 });
}

/** The profile's own debris colours, or `fallback`. */
function palette(p: WeaponVfx, fallback: readonly number[]): readonly number[] {
  return p.debrisColours?.map((c) => c.colour) ?? fallback;
}

/** The classic: fire, black-to-grey smoke, sparks, dirt and dust. */
const fire: Recipe = (b, p, g) => {
  fireball(b, 0xff7a14, 1);
  dustSkirt(b, g.dust);
  smokeColumn(b, { colour: 0x55464a, end: 0xbcb2ae, amount: p.smoke, glow: 1, spread: p.spread });
  sparkShower(b, { colours: [p.sparkColour, 0xffb030, 0xffe680], amount: p.sparks });
  embers(b, EMBERS);
  soilClods(b, g, p.debris);
};

/** A bright burst of jagged crystals and glitter: salt, frost or lamp rock. */
const salt: Recipe = (b, p, g) => {
  const colours = palette(p, [0xffffff, 0xd8ecff, 0xbcd8ff]);
  const main = colours[0] ?? 0xffffff;
  fireball(b, p.tint, 0.45);
  dustSkirt(b, 0xf2f6ff, 0.8);
  smokeColumn(b, { colour: main, end: 0xffffff, amount: 0.55, linger: 0.7 });
  sparkShower(b, { colours: [0xffffff, main], amount: p.sparks, width: 0.8, speed: 1.25 });
  embers(b, [0xffffff, main], 2);
  const shards = { kind: 'crystal', colours } as const;
  throwDebris(b, { ...shards, amount: 12 + b.radius * 7, size: 0.15, life: 1.7 });
  soilClods(b, g, 0.35);
};

/** Green goo: wobbling globs, drips and puddles. */
const slime: Recipe = (b, p, g) => {
  const goo = palette(p, [0x9bdc3c, 0x7cc42c, 0xc4f25a]);
  const main = goo[0] ?? p.tint;
  fireball(b, p.tint, 0.55);
  dustSkirt(b, main, 0.7);
  smokeColumn(b, { colour: p.tint, end: main, amount: 0.6, linger: 0.75 });
  throwDebris(b, { kind: 'blob', colours: goo, amount: 14 + b.radius * 6, size: 0.17, life: 1.6 });
  sparkShower(b, { colours: goo, amount: 0.9, gain: 1.2, width: 2.2, speed: 0.7, gravity: 16 });
  splats(b, goo, 12 + b.radius * 1.5, 3.8);
  soilClods(b, g, 0.3);
};

/** A bursting dew drop: a crown of water, spray and ripples. */
const water: Recipe = (b) => {
  const R = b.radius;
  const n = count(b, 10 + R * 3);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const out = R * between(b, 0.1, 0.5);
    puff(b, {
      x: b.x + Math.cos(a) * out,
      y: b.y + R * 0.1,
      z: b.z + Math.sin(a) * out,
      vx: Math.cos(a) * R * between(b, 1, 2.4),
      vy: R * between(b, 1.6, 3.6),
      vz: Math.sin(a) * R * between(b, 1, 2.4),
      from: R * 0.16,
      to: R * between(b, 0.2, 0.38),
      life: between(b, 0.55, 0.95),
      drag: 1.6,
      gravity: 8,
      colour: 0x8fdcff,
      colourEnd: 0xe8f8ff,
      alpha: 0.95,
      kind: PUFF_KIND.smoke,
      erodeFrom: 0.35,
      stretch: 1.25,
    });
  }
  dustSkirt(b, 0xdff4ff, 0.8);
  const drops = [0xbfeaff, 0x6cc8f4, 0xffffff];
  sparkShower(b, { colours: drops, amount: 1.8, gain: 1.1, width: 2, speed: 0.75, gravity: 16 });
  splats(b, [0x8fd6f6, 0xc8eeff], 6 + R, 1.4);
};

/** Slow billowing purple clouds full of drifting glowing spores. */
const spore: Recipe = (b, p) => {
  fireball(b, 0x8a3fd0, 0.4);
  const cloud = { colour: 0x8d5cc0, end: 0xd9b8f0, alpha: 0.8, spread: p.spread };
  smokeColumn(b, { ...cloud, amount: 1.5, linger: 1.3 });
  dustSkirt(b, 0xc79ce6, 1);
  embers(b, [0xe6a8ff, 0xb6ff8a, 0xffd0ff], 3.5);
  const motes = [0xb48ad8, 0xe0c8f0];
  throwDebris(b, { kind: 'blob', colours: motes, amount: 6 + b.radius * 3, size: 0.08 });
};

/** A scatter of small pops and angry beetles. */
const beetle: Recipe = (b, p, g) => {
  fireball(b, 0xd8a018, 0.6);
  smokeColumn(b, { colour: 0x5f6b3c, end: 0xb8c098, amount: 0.7, spread: p.spread });
  dustSkirt(b, g.dust, 0.7);
  const shells = [0x26382a, 0x3f6a34, 0x5a2a20];
  const bugs = { kind: 'beetle', colours: shells, speed: 0.85, life: 1.8 } as const;
  throwDebris(b, { ...bugs, amount: 8 + b.radius * 4, size: 0.14 });
  sparkShower(b, { colours: [0xd8ff6a, 0xffc040], amount: 0.6 });
  soilClods(b, g, 0.45);
};

/** Ground chewed apart: heaps of spoil, brown dust and grinding sparks. */
const drill: Recipe = (b, p, g) => {
  fireball(b, 0xff8a20, 0.4);
  dustSkirt(b, g.dust, 1.3);
  smokeColumn(b, { colour: g.soil, end: g.dust, amount: 0.9 });
  sparkShower(b, { colours: [p.sparkColour, 0xfff0b0], amount: 1.4, speed: 1.2 });
  soilClods(b, g, 2);
};

/** A burst parcel: fluttering paper, a puff and a small flash of fire. */
const paper: Recipe = (b, p, g) => {
  fireball(b, 0xff8a30, 0.6);
  smokeColumn(b, { colour: 0xd8cfc0, end: 0xfff6e4, amount: 0.7, glow: 0.6 });
  dustSkirt(b, g.dust, 0.7);
  const sheets = [0xfff6e4, 0xf0dcb4, 0xfff6e4, 0xe5483f];
  const scraps = { kind: 'paper', colours: sheets, speed: 0.9, life: 2 } as const;
  throwDebris(b, { ...scraps, amount: 14 + b.radius * 6, size: 0.12 });
  sparkShower(b, { colours: [p.sparkColour], amount: 0.5 });
  soilClods(b, g, 0.4);
};

/** The explosion recipe of each style. */
export const RECIPES: Readonly<Record<BurstStyle, Recipe>> = {
  fire,
  salt,
  slime,
  water,
  spore,
  beetle,
  drill,
  paper,
  leaf,
  nut,
  egg,
  pepper,
  magic,
};
