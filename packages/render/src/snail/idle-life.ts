/**
 * Seeded idle behaviour: the snail looks around, yawns, shakes, hops and grins now and then, so
 * a waiting snail feels alive. Cosmetic only.
 */

/** Contribution of idle behaviour this frame. */
export interface IdlePose {
  yaw: number;
  pitch: number;
  eyeYaw: number;
  eyePitch: number;
  yawn: number;
  grin: number;
  lid: number;
  hop: number;
  squash: number;
  roll: number;
}

/** A still pose. */
export const IDLE_REST: Readonly<IdlePose> = {
  yaw: 0,
  pitch: 0,
  eyeYaw: 0,
  eyePitch: 0,
  yawn: 0,
  grin: 0,
  lid: 0,
  hop: 0,
  squash: 0,
  roll: 0,
};

/** The fidgets a snail can pick. */
export const FIDGETS = ['left', 'right', 'up', 'yawn', 'grin', 'shake', 'hop', 'think'] as const;
/** A fidget name. */
export type Fidget = (typeof FIDGETS)[number];

const DURATION: Record<Fidget, number> = {
  left: 2.2,
  right: 2.2,
  up: 1.8,
  yawn: 1.8,
  grin: 1.6,
  shake: 0.8,
  hop: 0.6,
  think: 2.4,
};

const ease = (u: number): number => {
  const k = Math.min(1, Math.max(0, u));
  return k * k * (3 - 2 * k);
};

/** Pose of a fidget at progress `p` (0..1). */
export function fidgetPose(kind: Fidget, p: number): IdlePose {
  const out: IdlePose = { ...IDLE_REST };
  const e = ease(p / 0.2) * ease((1 - p) / 0.25);
  if (kind === 'left' || kind === 'right') {
    const s = kind === 'left' ? 1 : -1;
    out.yaw = 0.45 * s * e;
    // The eyes lead the head, then settle.
    out.eyeYaw = 0.4 * s * ease(p / 0.1) * ease((1 - p) / 0.3);
  } else if (kind === 'up') {
    out.pitch = 0.2 * e;
    out.eyePitch = 0.4 * e;
  } else if (kind === 'yawn') {
    out.yawn = e;
    out.squash = 0.06 * e;
  } else if (kind === 'grin') {
    out.grin = e;
    out.squash = 0.03 * Math.sin(p * 20) * e;
  } else if (kind === 'shake') {
    out.roll = 0.09 * Math.sin(p * 30) * (1 - p);
    out.lid = 0.9 * e;
  } else if (kind === 'hop') {
    out.squash = p < 0.3 ? -0.14 * Math.sin((p / 0.3) * Math.PI) : 0.1 * Math.sin((p - 0.3) * 4.5);
    out.hop = p > 0.3 ? 0.14 * Math.sin(((p - 0.3) / 0.7) * Math.PI) : 0;
  } else {
    out.pitch = -0.08 * e;
    out.eyeYaw = -0.35 * e;
    out.eyePitch = 0.35 * e;
  }
  return out;
}

/** Schedules random fidgets. */
export class IdleLife {
  private rng: number;
  private wait: number;
  private current: Fidget | null = null;
  private t = 0;

  /** @param seed - Per-snail seed so snails do not fidget together. */
  constructor(seed = 1) {
    this.rng = seed >>> 0 || 1;
    this.wait = 1.5 + 4 * this.random();
  }

  private random(): number {
    let x = this.rng;
    x ^= x << 13;
    x >>>= 0;
    x ^= x >>> 17;
    x ^= x << 5;
    this.rng = x >>> 0;
    return this.rng / 4294967296;
  }

  /** Advances; `busy` cancels any fidget. */
  update(dt: number, busy: boolean): IdlePose {
    if (busy) {
      this.current = null;
      return IDLE_REST;
    }
    if (!this.current) {
      this.wait -= dt;
      if (this.wait > 0) return IDLE_REST;
      this.current = FIDGETS[Math.floor(this.random() * FIDGETS.length)] as Fidget;
      this.t = 0;
    }
    this.t += dt;
    const p = this.t / DURATION[this.current];
    if (p >= 1) {
      this.current = null;
      this.wait = 2.5 + 5 * this.random();
      return IDLE_REST;
    }
    return fidgetPose(this.current, p);
  }
}
