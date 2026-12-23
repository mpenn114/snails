import { PUFF_KIND, type CloudPuffs, type PuffSpec } from './cloud-puffs.js';
import { emitChunk } from './chunk-pool.js';
import type { DebrisKind, DebrisKit } from './debris-kit.js';
import type { GroundSampler } from './ground-wave.js';
import type { SparkStreaks, StreakSpec } from './spark-streaks.js';

/** Everything a burst recipe needs to emit particles. */
export interface Burst {
  puffs: CloudPuffs;
  sparks: SparkStreaks;
  debris: DebrisKit;
  ground: GroundSampler;
  random: () => number;
  /** Tier particle multiplier. */
  quality: number;
  /** Blast centre. */
  x: number;
  y: number;
  z: number;
  /** Blast radius, metres. */
  radius: number;
}

/** `base` particles scaled by the tier multiplier; at least one unless quality is zero. */
export function count(b: Burst, base: number): number {
  if (b.quality === 0 || base <= 0) return 0;
  return Math.max(1, Math.round(base * b.quality));
}

/** A value between `lo` and `hi`. */
export function between(b: Burst, lo: number, hi: number): number {
  return lo + (hi - lo) * b.random();
}

/** Picks one of `list`. */
export function pick(b: Burst, list: readonly number[]): number {
  return list[Math.floor(b.random() * list.length)] ?? list[0] ?? 0xffffff;
}

/** Emits a puff with a random silhouette. */
export function puff(b: Burst, spec: PuffSpec): void {
  b.puffs.emit({ floorY: b.y - b.radius * 0.45, ...spec }, b.random());
}

/** The rolling fireball: a hot heart and lobes punching outwards. */
export function fireball(b: Burst, colour: number, amount = 1): void {
  // Big weapons billow beyond their crater so they feel mighty.
  const R = b.radius * (b.radius >= 4 ? 1.3 : 1);
  const n = count(b, (5 + R * 2) * amount);
  for (let i = 0; i < n; i++) {
    const a = b.random() * Math.PI * 2;
    const up = i === 0 ? 0.2 : between(b, -0.1, 1);
    const out = i === 0 ? 0 : Math.sqrt(Math.max(0, 1 - up * up * 0.6));
    const reach = R * between(b, 0.15, 0.5);
    const speed = R * between(b, 0.5, 1.4);
    puff(b, {
      x: b.x + Math.cos(a) * out * reach,
      y: b.y + R * 0.15 + up * reach,
      z: b.z + Math.sin(a) * out * reach,
      vx: Math.cos(a) * out * speed,
      vy: up * speed + R * 0.35,
      vz: Math.sin(a) * out * speed,
      from: R * (i === 0 ? 0.55 : 0.28),
      to: R * (i === 0 ? 0.95 : between(b, 0.4, 0.66)),
      delay: i === 0 ? 0 : between(b, 0, 0.07),
      life: between(b, 0.34, 0.56),
      drag: 4,
      gravity: -1.5,
      colour,
      alpha: 1,
      kind: PUFF_KIND.fire,
      heat: i === 0 ? 1.15 : between(b, 0.7, 1.05),
      erodeFrom: 0.42,
    });
  }
}

/** Options of {@link smokeColumn}. */
export interface SmokeLook {
  colour: number;
  end: number;
  amount?: number;
  alpha?: number;
  /** Fire glow under the fresh smoke. */
  glow?: number;
  /** Multiplier on lifetime. */
  linger?: number;
  /** Multiplier on spread. */
  spread?: number;
}

/** Billowing toon smoke that rises out of the fire and dissolves. */
export function smokeColumn(b: Burst, look: SmokeLook): void {
  const R = b.radius;
  const spread = look.spread ?? 1;
  const n = count(b, (6 + R * 2.4) * (look.amount ?? 1));
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + b.random();
    const out = R * between(b, 0.1, 0.62) * spread;
    const high = b.random();
    puff(b, {
      x: b.x + Math.cos(a) * out,
      y: b.y + R * (0.05 + high * 0.55),
      z: b.z + Math.sin(a) * out,
      vx: Math.cos(a) * R * between(b, 0.25, 0.85) * spread,
      vy: R * (0.35 + high) + between(b, 0.3, 0.9),
      vz: Math.sin(a) * R * between(b, 0.25, 0.85) * spread,
      from: R * between(b, 0.14, 0.26),
      to: R * between(b, 0.3, 0.55),
      delay: between(b, 0.07, 0.24),
      life: between(b, 1.4, 2.2) * (look.linger ?? 1),
      drag: 1.7,
      gravity: -0.7,
      colour: look.colour,
      colourEnd: look.end,
      alpha: look.alpha ?? 0.94,
      kind: PUFF_KIND.smoke,
      heat: look.glow ?? 0,
      erodeFrom: 0.36,
    });
  }
}

/** A skirt of dust rolling outwards along the ground. */
export function dustSkirt(b: Burst, colour: number, amount = 1): void {
  const R = b.radius;
  const n = count(b, (8 + R * 2.5) * amount);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + b.random() * 0.5;
    const start = R * 0.45;
    const reach = R * between(b, 1.15, 1.75);
    const x = b.x + Math.cos(a) * start;
    const z = b.z + Math.sin(a) * start;
    const top = b.y + R;
    const from = b.ground(x, z, top);
    const to = b.ground(b.x + Math.cos(a) * reach, b.z + Math.sin(a) * reach, top);
    const life = between(b, 0.6, 1.15);
    const speed = (reach - start) * 4.2;
    puff(b, {
      x,
      y: from + R * 0.12,
      z,
      vx: Math.cos(a) * speed,
      vy: (to - from) * 4.2 + R * 0.2,
      vz: Math.sin(a) * speed,
      from: R * 0.1,
      to: R * between(b, 0.24, 0.42),
      stretch: 0.62,
      life,
      drag: 4.2,
      gravity: -0.15,
      colour,
      alpha: 0.66,
      kind: PUFF_KIND.smoke,
      erodeFrom: 0.05,
      floorY: Math.min(from, to) - R * 0.1,
    });
  }
}

/** Streak settings of {@link sparkShower}. */
export interface SparkLook {
  colours: readonly number[];
  amount?: number;
  gain?: number;
  width?: number;
  speed?: number;
  gravity?: number;
}

/** Fast bright streaks flung out of the blast. */
export function sparkShower(b: Burst, look: SparkLook): void {
  const R = b.radius;
  const n = count(b, (10 + R * 8) * (look.amount ?? 1));
  for (let i = 0; i < n; i++) {
    const a = b.random() * Math.PI * 2;
    const up = between(b, -0.05, 1);
    const side = Math.sqrt(Math.max(0, 1 - up * up));
    const speed = (3 + R * between(b, 2.4, 5.2)) * (look.speed ?? 1);
    const spec: StreakSpec = {
      x: b.x,
      y: b.y + R * 0.2,
      z: b.z,
      vx: Math.cos(a) * side * speed,
      vy: up * speed,
      vz: Math.sin(a) * side * speed,
      life: between(b, 0.25, 0.65),
      width: (0.05 + 0.022 * R) * (look.width ?? 1),
      trail: 0.07,
      gravity: look.gravity ?? 12,
      drag: 2.2,
      colour: pick(b, look.colours),
      gain: look.gain ?? 2.6,
    };
    b.sparks.emit(spec);
  }
}

/** Glowing motes that drift and twinkle after the smoke starts to clear. */
export function embers(b: Burst, colours: readonly number[], amount = 1): void {
  const R = b.radius;
  const n = count(b, (4 + R * 4) * amount);
  for (let i = 0; i < n; i++) {
    const a = b.random() * Math.PI * 2;
    const out = R * between(b, 0.1, 0.9);
    b.sparks.emit({
      x: b.x + Math.cos(a) * out,
      y: b.y + R * between(b, 0, 0.7),
      z: b.z + Math.sin(a) * out,
      vx: Math.cos(a) * between(b, 0.2, 1.4),
      vy: between(b, 0.8, 3),
      vz: Math.sin(a) * between(b, 0.2, 1.4),
      life: between(b, 0.9, 2.2),
      width: 0.04 + 0.014 * R,
      trail: 0.09,
      gravity: 1.4,
      drag: 1.3,
      colour: pick(b, colours),
      gain: 2.4,
      flicker: 0.8,
    });
  }
}

/** How pieces are thrown by {@link throwDebris}. */
export interface Throw {
  kind: DebrisKind;
  colours: readonly number[];
  amount: number;
  size: number;
  speed?: number;
  life?: number;
}

/** Flings solid pieces that arc, spin and bounce on the ground below where they land. */
export function throwDebris(b: Burst, t: Throw): void {
  const R = b.radius;
  const n = count(b, t.amount);
  const grow = 0.9 + 0.3 * Math.min(R, 5);
  for (let i = 0; i < n; i++) {
    const a = b.random() * Math.PI * 2;
    const up = between(b, 0.55, 0.96);
    const side = Math.sqrt(1 - up * up);
    const speed = (3 + R * between(b, 1.2, 2.5)) * (t.speed ?? 1);
    const vx = Math.cos(a) * side * speed;
    const vz = Math.sin(a) * side * speed;
    const size = t.size * grow * (0.55 + b.random() * b.random() * 1.1);
    emitChunk(b.debris.pool(t.kind).pool, {
      x: b.x + Math.cos(a) * R * 0.3,
      y: b.y + 0.15,
      z: b.z + Math.sin(a) * R * 0.3,
      vx,
      vy: up * speed,
      vz,
      rx: b.random() * 6,
      ry: b.random() * 6,
      rz: b.random() * 6,
      sx: (b.random() - 0.5) * 16,
      sy: (b.random() - 0.5) * 16,
      sz: (b.random() - 0.5) * 16,
      size,
      colour: pick(b, t.colours),
      life: (t.life ?? 1.5) * between(b, 0.8, 1.3),
      floorY: b.ground(b.x + vx * 0.7, b.z + vz * 0.7, b.y + R) + size * 0.5,
    });
  }
}

/** Flat puddles left on the ground around the blast. */
export function splats(b: Burst, colours: readonly number[], amount: number, life = 2): void {
  const R = b.radius;
  const n = count(b, amount);
  for (let i = 0; i < n; i++) {
    const a = b.random() * Math.PI * 2;
    const out = i === 0 ? 0 : R * between(b, 0.5, 1.45);
    const x = b.x + Math.cos(a) * out;
    const z = b.z + Math.sin(a) * out;
    const size = R * (i === 0 ? 0.65 : between(b, 0.16, 0.34));
    emitChunk(b.debris.pool('splat').pool, {
      x,
      y: b.ground(x, z, b.y + R) + 0.14,
      z,
      ...{ vx: 0, vy: 0, vz: 0, rx: 0, ry: b.random() * 6, rz: 0, sx: 0, sy: 0, sz: 0 },
      size,
      colour: pick(b, colours),
      life,
      floorY: -1e4,
    });
  }
}
