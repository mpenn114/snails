import { yawBehindFacing, type CameraPose, type Point3 } from './camera-pose.js';
import type { SdfSampler } from './camera-occlusion.js';
import { clamp, unwrapAngle } from './damping.js';

/** A little to one side of dead astern, so the shell shows its spiral. */
const SIDE = 0.35;
/** How far ahead of the snail the view is centred, so about 6 m of ground shows in front. */
const LEAD = 2.2;
/** The readable height first, then up and over whatever is in the way. */
const PITCHES = [0.62, 0.82, 1.02, 1.2, 1.35];
const DISTANCE = 8.5;
/** Level views for tunnels and overhangs, tried only when nothing from above works. */
const LOW: readonly (readonly [number, number])[] = [
  [0.3, 6],
  [0.15, 5],
  [0.3, 3.8],
  [1.35, 5],
  [1.35, 3.5],
  [0.7, 3],
];
/** Turning behind the snail: ignored within this angle, then this fast at most (rad/s). */
const YAW_SLACK = 0.3;
const YAW_RATE = 1.1;
/** A turn-about must last this long before the camera follows it round (s). */
const YAW_PATIENCE = 0.4;
const RISE_RATE = 1.4;
const SINK_RATE = 0.45;
const SINK_AFTER = 0.8;

/** Largest share of the picture that ground near the lens may take. */
const MAX_NEAR = 0.22;
/** Shorter booms, for when the full one has a bank across the picture. */
const SHORT: readonly (readonly [number, number])[] = [
  [0.82, 6.5],
  [1.02, 6],
  [1.2, 6],
];

/** The shape of the picture, for judging how much of it near ground takes. */
export interface WalkLens {
  fov: number;
  aspect: number;
}

/** The snail a {@link WalkCamera} follows. */
export interface WalkSubject {
  position: Point3;
  facing: number;
}

/** Whether rock lies between the lens and a point (the last stretch is the ground it sits on). */
function blocked(eye: Point3, p: Point3, sdf: SdfSampler): boolean {
  const len = Math.hypot(p.x - eye.x, p.y - eye.y, p.z - eye.z);
  const steps = Math.max(8, Math.ceil(len / 0.35));
  for (let i = 0; i <= steps; i++) {
    const k = (i / steps) * (1 - 0.3 / Math.max(len, 1));
    const x = eye.x + (p.x - eye.x) * k;
    const y = eye.y + (p.y - eye.y) * k;
    const z = eye.z + (p.z - eye.z) * k;
    if (sdf(x, y, z) < 0) return true;
  }
  return false;
}

/** How much of the snail (head, shell, both flanks) a lens there sees, 0..1. */
export function snailSeen(
  pose: CameraPose,
  at: Point3,
  sdf: SdfSampler,
  others: readonly Point3[] = [],
): number {
  const h = Math.cos(pose.pitch) * pose.distance;
  const eye = {
    x: pose.target.x + Math.cos(pose.yaw) * h,
    y: pose.target.y + Math.sin(pose.pitch) * pose.distance,
    z: pose.target.z + Math.sin(pose.yaw) * h,
  };
  if (sdf(eye.x, eye.y, eye.z) < 0.4) return 0;
  // Another snail at the lens would fill the picture.
  const crowded = others.some((o) => Math.hypot(o.x - eye.x, o.y - eye.y, o.z - eye.z) < 3.5);
  const rx = -Math.sin(pose.yaw) * 0.35;
  const rz = Math.cos(pose.yaw) * 0.35;
  const points = [
    { x: at.x, y: at.y + 0.9, z: at.z },
    { x: at.x, y: at.y + 0.45, z: at.z },
    { x: at.x + rx, y: at.y + 0.5, z: at.z + rz },
    { x: at.x - rx, y: at.y + 0.5, z: at.z - rz },
  ];
  const seen = points.filter((p) => !blocked(eye, p, sdf)).length / points.length;
  return crowded ? seen * 0.4 : seen;
}

/** Where the lens of an orbit pose is. */
function eyeOf(pose: CameraPose): Point3 {
  const h = Math.cos(pose.pitch) * pose.distance;
  return {
    x: pose.target.x + Math.cos(pose.yaw) * h,
    y: pose.target.y + Math.sin(pose.pitch) * pose.distance,
    z: pose.target.z + Math.sin(pose.yaw) * h,
  };
}

/** Share of the picture filled by ground much closer to the lens than the snail is. */
export function nearShare(pose: CameraPose, lens: WalkLens, sdf: SdfSampler): number {
  const eye = eyeOf(pose);
  const cp = Math.cos(pose.pitch);
  const sp = Math.sin(pose.pitch);
  const c = Math.cos(pose.yaw);
  const n = Math.sin(pose.yaw);
  const tanV = Math.tan((lens.fov * Math.PI) / 360);
  const tanH = tanV * lens.aspect;
  const reach = pose.distance * 0.65;
  let hits = 0;
  let total = 0;
  for (const sy of [0.75, 0.25, -0.25, -0.75]) {
    for (const sx of [-0.85, -0.5, -0.17, 0.17, 0.5, 0.85]) {
      // Forward, plus right and up of the view.
      const x = -c * cp + n * sx * tanH - c * sp * sy * tanV;
      const y = -sp + cp * sy * tanV;
      const z = -n * cp - c * sx * tanH - n * sp * sy * tanV;
      const l = Math.hypot(x, y, z);
      total++;
      for (let t = 0.4; t < reach; t += 0.45) {
        if (sdf(eye.x + (x * t) / l, eye.y + (y * t) / l, eye.z + (z * t) / l) >= 0) continue;
        hits++;
        break;
      }
    }
  }
  return hits / total;
}

/**
 * The calm movement camera of the phone: stays behind at a readable height, turns lazily, and
 * when rock gets in the way goes up and over rather than round or into the snail.
 */
export class WalkCamera {
  private yaw: number | null = null;
  private pitch = PITCHES[0]!;
  private distance = DISTANCE;
  private turning = 0;
  private clear = 0;

  /** Forgets the view, so the next frame starts straight behind the snail. */
  reset(): void {
    this.yaw = null;
  }

  /** The pose for this frame. */
  update(
    dt: number,
    snail: WalkSubject,
    sdf: SdfSampler,
    others: readonly Point3[] = [],
    lens: WalkLens = { fov: 60, aspect: 16 / 9 },
  ): CameraPose {
    const behind = yawBehindFacing(snail.facing) + SIDE;
    const fresh = this.yaw === null;
    this.turn(dt, behind);
    const want = this.choose(snail.position, sdf, others, lens);
    if (fresh) [this.pitch, this.distance] = want;
    else this.ease(dt, want);
    return this.pose(snail.position, this.pitch, this.distance, sdf);
  }

  private turn(dt: number, behind: number): void {
    if (this.yaw === null) {
      this.yaw = behind;
      return;
    }
    const off = unwrapAngle(behind, this.yaw) - this.yaw;
    this.turning = Math.abs(off) > YAW_SLACK ? this.turning + dt : 0;
    if (this.turning < YAW_PATIENCE) return;
    const step = Math.min(Math.abs(off) - YAW_SLACK * 0.5, YAW_RATE * dt);
    this.yaw += Math.sign(off) * Math.max(0, step);
  }

  private pose(at: Point3, pitch: number, distance: number, sdf: SdfSampler): CameraPose {
    const yaw = this.yaw ?? 0;
    const target = { x: at.x, y: at.y + 0.6, z: at.z };
    // Look ahead as far as open air allows, never into a wall.
    for (let lead = LEAD; lead > 0; lead -= 0.55) {
      const x = at.x - Math.cos(yaw) * lead;
      const z = at.z - Math.sin(yaw) * lead;
      if (sdf(x, target.y, z) > 0.3) {
        target.x = x;
        target.z = z;
        break;
      }
    }
    return { target, yaw, pitch, distance };
  }

  /** The lowest view that sees the snail past a clean foreground; failing that the best one. */
  private choose(
    at: Point3,
    sdf: SdfSampler,
    others: readonly Point3[],
    lens: WalkLens,
  ): [number, number] {
    const views = [...PITCHES.map((p) => [p, DISTANCE] as const), ...SHORT, ...LOW];
    let best: [number, number] = [PITCHES[0]!, DISTANCE];
    let most = -Infinity;
    for (const [pitch, distance] of views) {
      const pose = this.pose(at, pitch, distance, sdf);
      const seen = snailSeen(pose, at, sdf, others);
      const bank = Math.max(0, nearShare(pose, lens, sdf) - MAX_NEAR);
      const score = seen - bank * 1.5;
      if (score > most) [best, most] = [[pitch, distance], score];
      if (seen >= 0.75 && bank === 0) break;
    }
    return best;
  }

  private ease(dt: number, [pitch, distance]: [number, number]): void {
    const lower = pitch < this.pitch - 0.01 || distance > this.distance + 0.1;
    this.clear = lower ? this.clear + dt : 0;
    // Rise at once; come down only once the way has stayed open for a moment.
    if (!lower || this.clear > SINK_AFTER) {
      const rate = (lower ? SINK_RATE : RISE_RATE) * dt;
      this.pitch += clamp(pitch - this.pitch, -rate, rate);
      this.distance += clamp(distance - this.distance, -4 * dt, 4 * dt);
    }
  }
}
