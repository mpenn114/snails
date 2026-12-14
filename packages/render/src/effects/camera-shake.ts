/** Trauma lost per second (full trauma lasts 1/DECAY seconds). */
export const SHAKE_DECAY = 1.8;
/** Peak positional offset in metres at trauma 1. */
export const SHAKE_MAX_OFFSET = 0.45;
/** Peak roll in radians at trauma 1. */
export const SHAKE_MAX_ROLL = 0.012;

/** Shake offset written by {@link CameraShake.sample}. */
export interface ShakeOffset {
  x: number;
  y: number;
  z: number;
  roll: number;
}

/**
 * Trauma-based camera shake (squared trauma drives a sum of sines, so no noise tables and no
 * allocation). Blasts add trauma scaled by their size and by distance from the camera; `scale`
 * is the reduced-motion multiplier (0 turns shake off completely).
 */
export class CameraShake {
  private trauma = 0;
  private clock = 0;

  /** Creates a shake with amplitude multiplier `scale` (0 = disabled). */
  constructor(private scale = 1) {}

  /** Current trauma in [0,1]. */
  get level(): number {
    return this.trauma;
  }

  /** Sets the amplitude multiplier (reduced motion passes 0). */
  setScale(scale: number): void {
    this.scale = Math.max(0, scale);
    if (this.scale === 0) this.trauma = 0;
  }

  /** Trauma a blast of `radius` metres adds at `distance` metres from the camera. */
  static traumaFor(radius: number, distance: number): number {
    const size = Math.min(1, Math.max(0, radius) / 7);
    const reach = 10 + radius * 5;
    const d = distance / reach;
    return size * (0.25 + 0.75 * size) * (1 / (1 + d * d * 4));
  }

  /** Adds the shake of one blast at world position `(bx,by,bz)` seen from camera `(cx,cy,cz)`. */
  addBlast(
    radius: number,
    bx: number,
    by: number,
    bz: number,
    cx: number,
    cy: number,
    cz: number,
  ): void {
    if (this.scale <= 0) return;
    const t = CameraShake.traumaFor(radius, Math.hypot(bx - cx, by - cy, bz - cz));
    this.trauma = Math.min(1, this.trauma + t);
  }

  /** Decays trauma by `dt` seconds. */
  update(dt: number): void {
    this.clock += dt;
    this.trauma = Math.max(0, this.trauma - SHAKE_DECAY * dt);
  }

  /** Writes the current offset into `out` (zero when calm or disabled). No allocation. */
  sample(out: ShakeOffset): ShakeOffset {
    const a = this.scale > 0 ? this.trauma * this.trauma * this.scale : 0;
    const t = this.clock;
    out.x = a * SHAKE_MAX_OFFSET * (Math.sin(t * 47.1) + 0.5 * Math.sin(t * 91.3 + 1.7));
    out.y = a * SHAKE_MAX_OFFSET * (Math.sin(t * 53.7 + 2.1) + 0.5 * Math.sin(t * 83.9));
    out.z = a * SHAKE_MAX_OFFSET * 0.5 * Math.sin(t * 41.3 + 4.2);
    out.roll = a * SHAKE_MAX_ROLL * Math.sin(t * 37.9 + 0.6);
    return out;
  }
}
