import { PALETTE, hexToRgb } from '../style/palette.js';

/** Counts of each effect element for one explosion. */
export interface BlastCounts {
  /** Puffy smoke balls. */
  smoke: number;
  /** Debris chunks (cubes and wedges together). */
  debris: number;
  /** Bright sparks. */
  sparks: number;
}

/** Clamps `v` into [lo, hi]. */
function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

/** Cubic ease-out on [0,1]. */
export function easeOutCubic(t: number): number {
  const c = 1 - clamp(t, 0, 1);
  return 1 - c * c * c;
}

/** Cubic ease-in on [0,1]. */
export function easeInCubic(t: number): number {
  const c = clamp(t, 0, 1);
  return c * c * c;
}

/**
 * How many smoke balls, debris chunks and sparks one explosion emits. Scales with blast radius
 * (metres) and the tier particle multiplier `quality` (1 = display high, 0.25 = phone). The art
 * direction asks for 5 to 9 smoke balls and 6 to 14 debris chunks at the standard radius.
 */
export function blastCounts(radius: number, quality: number): BlastCounts {
  const r = clamp(radius, 0.1, 12);
  const q = clamp(quality, 0, 2);
  if (q === 0) return { smoke: 0, debris: 0, sparks: 0 };
  return {
    smoke: Math.round(clamp((6 + r * 2) * q, 3, 20)),
    debris: Math.round(clamp((5 + r * 2.2) * q, 3, 24)),
    sparks: Math.round(clamp(r * 5 * q, 2, 28)),
  };
}

/** Smoke puff radius multiplier over normalised age: billows out and keeps swelling as it thins. */
export function smokeScale(t: number): number {
  return 0.45 + 0.75 * easeOutCubic(t);
}

/** Debris scale over normalised age: full size, then shrinks away over the last 25%. */
export function debrisScale(t: number): number {
  return 1 - easeInCubic((clamp(t, 0, 1) - 0.75) / 0.25);
}

/** Trail puff scale over normalised age: quick pop to full size, then shrinks to nothing. */
export function puffScale(t: number): number {
  const c = clamp(t, 0, 1);
  return Math.min(1, c / 0.12 + 0.35) * (1 - easeInCubic(c));
}

/** Shockwave ring radius fraction (of its final radius) over normalised age: a hard fast burst. */
export function ringScale(t: number): number {
  return 0.2 + 0.8 * (1 - Math.pow(1 - clamp(t, 0, 1), 4));
}

/** Shockwave ring opacity over normalised age: instant, full, then a fast fade (peak 1). */
export function ringOpacity(t: number): number {
  const c = clamp(t, 0, 1);
  const f = 1 - c;
  return Math.min(1, c / 0.03 + 0.5) * f * f;
}

/** HDR multiplier on the ring colour so the post bloom catches it (over 1 = brighter than white). */
export const RING_GAIN = 2.6;

/** HDR multiplier on the flash ball colour at birth (decays with {@link flashOpacity}). */
export const FLASH_GAIN = 4.5;

/** Seconds the flash light and ball live (very short: a punch, not a glow). */
export const FLASH_LIFE = 0.14;

/** Flash ball opacity over normalised age (peak 1, fast fade; the HDR core feeds the bloom). */
export function flashOpacity(t: number): number {
  const f = 1 - clamp(t, 0, 1);
  return f * f;
}

/** Flash ball radius multiplier (of blast radius) over normalised age. */
export function flashScale(t: number): number {
  return 0.3 + 0.4 * easeOutCubic(t);
}

const [PAPER_R, PAPER_G, PAPER_B] = hexToRgb(PALETTE.uiPaper);

/**
 * Smoke ball colour (sRGB 0..1) over normalised age, written into `out[0..2]`: starts a dim
 * warm grey (darker than the fire beside it, so the fire reads against it) and sinks to a dark
 * charcoal as it swells, then the alpha dissolves it.
 */
export function smokeColour(t: number, out: Float32Array | number[]): void {
  const k = 0.5 - 0.3 * easeOutCubic(clamp(t, 0, 1) / 0.7);
  out[0] = (PAPER_R / 255) * k;
  out[1] = (PAPER_G / 255) * k * 0.97;
  out[2] = (PAPER_B / 255) * k * 0.94;
}

/** Smoke puff opacity over normalised age: fades in fast, peaks (0.75), then dissolves. */
export function smokeAlpha(t: number): number {
  const c = clamp(t, 0, 1);
  const f = 1 - c * c;
  return 0.75 * Math.min(1, c / 0.08) * f * f;
}

/** Trail wisp radius multiplier over normalised age: a small puff that swells as it drifts off. */
export function wispScale(t: number): number {
  return 0.5 + 1.1 * easeOutCubic(t);
}

/** Trail wisp opacity over normalised age: soft peak (0.45) near the start, then a long fade. */
export function wispAlpha(t: number): number {
  const c = clamp(t, 0, 1);
  const f = 1 - c;
  return 0.45 * Math.min(1, c / 0.06 + 0.3) * f * f;
}

/** Weighted terrain colours debris is tinted with (soil heavy, some grass turf, rock). */
export const DEBRIS_COLOURS: readonly { colour: number; weight: number }[] = [
  { colour: PALETTE.soil, weight: 4 },
  { colour: PALETTE.grassTop, weight: 3 },
  { colour: PALETTE.deepSoil, weight: 2 },
  { colour: PALETTE.rock, weight: 1.5 },
];

/** Picks a debris colour from `u` in [0,1) by the weights in {@link DEBRIS_COLOURS}. */
export function pickDebrisColour(u: number): number {
  let total = 0;
  for (const d of DEBRIS_COLOURS) total += d.weight;
  let x = clamp(u, 0, 0.999999) * total;
  for (const d of DEBRIS_COLOURS) {
    if (x < d.weight) return d.colour;
    x -= d.weight;
  }
  return PALETTE.soil;
}

/** Dust ring final radius (metres) for a blast radius. */
export function ringRadius(radius: number): number {
  return radius * 1.7;
}

/** Fire ball count for a blast of `radius` metres at tier multiplier `quality` (0 gives none). */
export function fireCount(radius: number, quality: number): number {
  const q = clamp(quality, 0, 2);
  if (q === 0) return 0;
  return Math.round(clamp((3 + clamp(radius, 0.1, 12) * 1.1) * q, 2, 14));
}

/** Fire ball radius multiplier over normalised age: flares up fast then shrinks as it burns out. */
export function fireScale(t: number): number {
  const c = clamp(t, 0, 1);
  return (0.5 + 0.7 * easeOutCubic(c * 2.5)) * (1 - 0.6 * easeInCubic(c));
}

/**
 * Fire brightness ramp (multiplies the weapon's flame tint) written into `out[0..2]`, values may
 * exceed 1 (HDR, for the bloom): white-hot at birth, the saturated tint through the body, then a
 * dark ember red-brown as it dies. Over life.
 */
export function fireColour(t: number, out: Float32Array | number[]): void {
  const c = clamp(t, 0, 1);
  const hot = Math.max(0, 1 - c / 0.22);
  const body = 1.15 * (1 - easeInCubic(c)) + 0.12;
  const sat = 1 - 0.55 * c;
  out[0] = body + 1.6 * hot;
  out[1] = body * sat * (1 - 0.45 * c) + 1.5 * hot;
  out[2] = body * sat * (1 - 0.85 * c) + 1.4 * hot;
}

/** Fire ball opacity over normalised age: instant, bright, then a fast fade (peak 0.95). */
export function fireAlpha(t: number): number {
  const c = clamp(t, 0, 1);
  const f = 1 - c;
  return 0.95 * Math.min(1, c / 0.05 + 0.4) * f * f;
}

/** Ember (projectile glow trail) radius multiplier over normalised age: shrinks to nothing. */
export function emberScale(t: number): number {
  return 0.9 * (1 - clamp(t, 0, 1)) + 0.1;
}

/** Ember opacity over normalised age: bright at birth, quadratic fade (peak 0.9). */
export function emberAlpha(t: number): number {
  const f = 1 - clamp(t, 0, 1);
  return 0.9 * f * f;
}
