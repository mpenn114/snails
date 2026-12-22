/** Small animation curves shared by the debris and trail effects. */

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

/** Seconds the flash light punch lasts (very short: a punch, not a glow). */
export const FLASH_LIFE = 0.14;

/** Debris scale over normalised age: full size, then shrinks away over the last 25%. */
export function debrisScale(t: number): number {
  return 1 - easeInCubic((clamp(t, 0, 1) - 0.75) / 0.25);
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
