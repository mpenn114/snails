import { poseToPosition, type CameraPose, type Point3 } from './camera-pose.js';
import type { SdfSampler } from './camera-occlusion.js';
import type { Lens } from './shot-math.js';

/** A solid piece of scenery the camera should not look through. */
export interface Occluder {
  x: number;
  y: number;
  z: number;
  r: number;
}

/** What makes a view good. */
export interface ViewQuery {
  /** Points that must be seen (snail head and body, target, ...). */
  subjects: readonly Point3[];
  sdf: SdfSampler;
  occluders: readonly Occluder[];
  lens: Lens;
}

/** An adjustment to a shot's authored pose. */
export interface ViewOffset {
  yaw: number;
  pitch: number;
  /** Distance multiplier. */
  scale: number;
}

/** The authored pose, unchanged. */
export const NO_OFFSET: ViewOffset = { yaw: 0, pitch: 0, scale: 1 };

/** Applies an offset to a pose (a copy). */
export function offsetPose(p: CameraPose, o: ViewOffset): CameraPose {
  return {
    target: { ...p.target },
    yaw: p.yaw + o.yaw,
    pitch: p.pitch + o.pitch,
    distance: p.distance * o.scale,
  };
}

function inSphere(x: number, y: number, z: number, list: readonly Occluder[]): boolean {
  return list.some((o) => (x - o.x) ** 2 + (y - o.y) ** 2 + (z - o.z) ** 2 < o.r * o.r);
}

/** Whether the line from the lens to a subject is free of rock and scenery. */
function seen(eye: Point3, p: Point3, q: ViewQuery, near: readonly Occluder[]): boolean {
  const len = Math.hypot(p.x - eye.x, p.y - eye.y, p.z - eye.z);
  // The last metre is skipped: the subject stands on the ground.
  const end = 1 - 1 / Math.max(len, 1.5);
  const steps = Math.min(28, Math.max(8, Math.ceil(len / 0.7)));
  for (let i = 0; i <= steps; i++) {
    const k = (i / steps) * end;
    const x = eye.x + (p.x - eye.x) * k;
    const y = eye.y + (p.y - eye.y) * k;
    const z = eye.z + (p.z - eye.z) * k;
    if (q.sdf(x, y, z) < 0 || inSphere(x, y, z, near)) return false;
  }
  return true;
}

/** How far a ray goes before meeting rock or scenery (capped at `max`). */
function reach(eye: Point3, d: Point3, max: number, q: ViewQuery): number {
  for (let t = 0.5; t < max; t += Math.max(0.6, t * 0.22)) {
    const x = eye.x + d.x * t;
    const y = eye.y + d.y * t;
    const z = eye.z + d.z * t;
    if (q.sdf(x, y, z) < 0 || inSphere(x, y, z, q.occluders)) return t;
  }
  return max;
}

/** Fractions of the frame that are open sky/distance, and that are blocked right by the lens. */
function coverage(eye: Point3, pose: CameraPose, q: ViewQuery): { open: number; wall: number } {
  const tanV = Math.tan((q.lens.fov * Math.PI) / 360);
  const tanH = tanV * q.lens.aspect;
  const cp = Math.cos(pose.pitch);
  const sp = Math.sin(pose.pitch);
  const f = { x: -Math.cos(pose.yaw) * cp, y: -sp, z: -Math.sin(pose.yaw) * cp };
  const r = { x: Math.sin(pose.yaw), z: -Math.cos(pose.yaw) };
  const u = { x: -Math.cos(pose.yaw) * sp, y: cp, z: -Math.sin(pose.yaw) * sp };
  let open = 0;
  let wall = 0;
  let total = 0;
  for (const sy of [0.75, 0.25, -0.3, -0.7]) {
    for (const sx of [-0.8, -0.4, 0, 0.4, 0.8]) {
      const d = {
        x: f.x + r.x * sx * tanH + u.x * sy * tanV,
        y: f.y + u.y * sy * tanV,
        z: f.z + r.z * sx * tanH + u.z * sy * tanV,
      };
      const l = Math.hypot(d.x, d.y, d.z);
      const hit = reach(eye, { x: d.x / l, y: d.y / l, z: d.z / l }, 30, q);
      total++;
      if (hit >= 30) open++;
      else if (hit < Math.max(6, pose.distance * 0.6)) wall++;
    }
  }
  return { open: open / total, wall: wall / total };
}

/** Score of a pose: visible subjects first, then an uncluttered lens and some sky. */
export function scoreView(pose: CameraPose, q: ViewQuery): number {
  const eye = poseToPosition(pose);
  if (q.sdf(eye.x, eye.y, eye.z) < 0.4 || inSphere(eye.x, eye.y, eye.z, q.occluders)) return -10;
  // Scenery the subject is standing inside cannot be avoided from anywhere.
  const near = q.occluders.filter(
    (o) => !q.subjects.some((p) => Math.hypot(p.x - o.x, p.y - o.y, p.z - o.z) < o.r),
  );
  const visible = q.subjects.length
    ? q.subjects.filter((p) => seen(eye, p, q, near)).length / q.subjects.length
    : 1;
  const c = coverage(eye, pose, { ...q, occluders: near });
  const sky = 1 - Math.abs(c.open - 0.4);
  return visible * 6 - c.wall * 4 + sky;
}

/** The offsets worth trying; `turn` bounds how far the yaw may swing. */
export function candidates(turn: number, distance = 10): ViewOffset[] {
  const out: ViewOffset[] = [];
  for (const yaw of [0, -0.35, 0.35, -0.8, 0.8, -1.4, 1.4, Math.PI]) {
    if (Math.abs(yaw) > turn) continue;
    for (const pitch of [0, 0.16, 0.36]) out.push({ yaw, pitch, scale: 1 });
    // Character close-ups are already as near as they should get.
    if (distance > 5) out.push({ yaw, pitch: 0.1, scale: 0.75 });
  }
  return out;
}

/** What it costs to depart from the authored pose. */
function penalty(o: ViewOffset): number {
  return Math.abs(o.yaw) * 0.35 + o.pitch * 1.2 + (1 - o.scale);
}

/** How much better a new view must be before the shot changes its mind. */
const HYSTERESIS = 0.9;

/** Picks the best offset, sticking with `current` unless another is clearly better. */
export function pickOffset(
  pose: CameraPose,
  q: ViewQuery,
  turn: number,
  current: ViewOffset | null,
): ViewOffset {
  const value = (o: ViewOffset): number => scoreView(offsetPose(pose, o), q) - penalty(o);
  let best = current ?? NO_OFFSET;
  let bestScore = value(best) + (current ? HYSTERESIS : 0);
  for (const o of candidates(turn, pose.distance)) {
    const s = value(o);
    if (s > bestScore) [best, bestScore] = [o, s];
  }
  return best;
}

/** Seconds between re-checks of a running shot. */
const RECHECK = 0.45;

/** Remembers the chosen viewpoint per shot so the camera does not dither. */
export class ViewSolver {
  private key = '';
  private offset: ViewOffset | null = null;
  private since = 0;

  /** Returns the pose to use for shot `key` this frame. */
  solve(
    key: string,
    pose: CameraPose,
    q: ViewQuery,
    turn: number,
    dt: number,
  ): { pose: CameraPose; changed: boolean } {
    const fresh = key !== this.key;
    this.since += dt;
    let changed = false;
    if (fresh || this.since >= RECHECK) {
      const next = pickOffset(pose, q, turn, fresh ? null : this.offset);
      changed = !fresh && next !== this.offset;
      this.offset = next;
      this.key = key;
      this.since = 0;
    }
    return { pose: offsetPose(pose, this.offset ?? NO_OFFSET), changed };
  }
}
