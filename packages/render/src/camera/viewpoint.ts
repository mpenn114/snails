import {
  clampPoint,
  poseToPosition,
  type CameraPose,
  type Point3,
  type WorldBounds,
} from './camera-pose.js';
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
  /** The box the lens is kept inside, so a pose is judged where the camera would really be. */
  bounds?: WorldBounds;
  /** Furthest the distance may be stretched to find a view (unlimited when omitted). */
  maxScale?: number;
  /** Highest pitch the view may be raised to. */
  maxPitch?: number;
  /** A hero shot: rock standing behind the subject counts against it, and it never moves in. */
  open?: boolean;
  /** Lowest a subject may sit, as a share of the half-height below centre (default 0.6). */
  floor?: number;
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
    pitch: Math.min(1.25, p.pitch + o.pitch),
    distance: p.distance * o.scale,
  };
}

function inSphere(x: number, y: number, z: number, list: readonly Occluder[]): boolean {
  return list.some((o) => (x - o.x) ** 2 + (y - o.y) ** 2 + (z - o.z) ** 2 < o.r * o.r);
}

/** Camera axes of a pose. */
function basis(pose: CameraPose): { f: Point3; r: Point3; u: Point3 } {
  const cp = Math.cos(pose.pitch);
  const sp = Math.sin(pose.pitch);
  const c = Math.cos(pose.yaw);
  const n = Math.sin(pose.yaw);
  return {
    f: { x: -c * cp, y: -sp, z: -n * cp },
    r: { x: n, y: 0, z: -c },
    u: { x: -c * sp, y: cp, z: -n * sp },
  };
}

/** Whether the line from the lens to a point is free of rock and scenery. */
function seen(eye: Point3, p: Point3, q: ViewQuery, near: readonly Occluder[]): boolean {
  const len = Math.hypot(p.x - eye.x, p.y - eye.y, p.z - eye.z);
  // The last half metre is skipped: subjects rest on the ground.
  const end = 1 - 0.5 / Math.max(len, 1);
  const steps = Math.min(48, Math.max(8, Math.ceil(len / 0.5)));
  for (let i = 0; i <= steps; i++) {
    const k = (i / steps) * end;
    const x = eye.x + (p.x - eye.x) * k;
    const y = eye.y + (p.y - eye.y) * k;
    const z = eye.z + (p.z - eye.z) * k;
    if (q.sdf(x, y, z) < 0 || inSphere(x, y, z, near)) return false;
  }
  return true;
}

/** Half the size of the silhouette sampled around each subject point, in metres. */
const HALF = 0.35;

/** Share of a subject's silhouette (centre, sides, top, bottom) that the lens can see. */
function silhouette(
  eye: Point3,
  p: Point3,
  r: Point3,
  q: ViewQuery,
  near: readonly Occluder[],
): number {
  const offsets = [
    [0, 0],
    [HALF, 0],
    [-HALF, 0],
    [0, HALF],
    [0, -HALF * 0.6],
  ] as const;
  const hits = offsets.filter(([side, up]) =>
    seen(eye, { x: p.x + r.x * side, y: p.y + up, z: p.z + r.z * side }, q, near),
  );
  return hits.length / offsets.length;
}

/** Anything this near the lens counts as a wall in front of it, in metres. */
export const NEAR_WALL = 4;
/** Largest share of the picture near terrain may cover. */
export const MAX_WALL = 0.25;
/** Extra share that rock standing above the subject, further off, may take. */
const TOWER_ALLOWANCE = 0.08;

/** Share of the picture covered by terrain or scenery close to the lens (ray sampled). */
export function wallShare(eye: Point3, pose: CameraPose, q: ViewQuery): number {
  const { f, r, u } = basis(pose);
  const tanV = Math.tan((q.lens.fov * Math.PI) / 360);
  const tanH = tanV * q.lens.aspect;
  let wall = 0;
  let tower = 0;
  let total = 0;
  for (const sy of [0.8, 0.4, 0, -0.4, -0.8]) {
    for (const sx of [-0.85, -0.6, -0.36, -0.12, 0.12, 0.36, 0.6, 0.85]) {
      const d = {
        x: f.x + r.x * sx * tanH + u.x * sy * tanV,
        y: f.y + u.y * sy * tanV,
        z: f.z + r.z * sx * tanH + u.z * sy * tanV,
      };
      const l = Math.hypot(d.x, d.y, d.z);
      total++;
      const reach = Math.max(12, pose.distance * 2.5);
      for (let t = 0.3; t <= reach; t += t < NEAR_WALL ? 0.35 : 0.8) {
        const k = t / l;
        const x = eye.x + d.x * k;
        const y = eye.y + d.y * k;
        const z = eye.z + d.z * k;
        if (q.sdf(x, y, z) < 0 || inSphere(x, y, z, q.occluders)) {
          // Further off, only rock rising above the subject walls the picture in.
          if (t <= NEAR_WALL) wall++;
          else if (y >= pose.target.y + 1.2) tower++;
          break;
        }
      }
    }
  }
  // Distant cliffs may fill a little more of the picture than rock at the lens.
  return Math.max(wall / total, (wall + tower) / total - TOWER_ALLOWANCE);
}

/** Largest share of a hero shot's upper half that may be rock rising above the subject. */
const MAX_CLIFF = 0.15;

/** Share of the upper half of the picture that is terrain standing above the subject, at any range. */
export function cliffShare(eye: Point3, pose: CameraPose, q: ViewQuery): number {
  const { f, r, u } = basis(pose);
  const tanV = Math.tan((q.lens.fov * Math.PI) / 360);
  const tanH = tanV * q.lens.aspect;
  let cliff = 0;
  let total = 0;
  for (const sy of [0.8, 0.55, 0.3, 0.05]) {
    for (const sx of [-0.8, -0.48, -0.16, 0.16, 0.48, 0.8]) {
      const dx = f.x + r.x * sx * tanH + u.x * sy * tanV;
      const dy = f.y + u.y * sy * tanV;
      const dz = f.z + r.z * sx * tanH + u.z * sy * tanV;
      const l = Math.hypot(dx, dy, dz);
      total++;
      for (let t = 1; t <= 50; t += 1.4) {
        const y = eye.y + (dy * t) / l;
        if (q.sdf(eye.x + (dx * t) / l, y, eye.z + (dz * t) / l) >= 0) continue;
        if (y > pose.target.y + 1.5) cliff++;
        break;
      }
    }
  }
  return cliff / total;
}

/** Whether a point falls inside the picture of a pose. */
function framed(eye: Point3, pose: CameraPose, p: Point3, lens: Lens, floor: number): boolean {
  const { f, r, u } = basis(pose);
  const d = { x: p.x - eye.x, y: p.y - eye.y, z: p.z - eye.z };
  const z = d.x * f.x + d.y * f.y + d.z * f.z;
  const tanV = Math.tan((lens.fov * Math.PI) / 360);
  return (
    z > 0 &&
    Math.abs(d.x * r.x + d.z * r.z) < z * tanV * lens.aspect * 0.85 &&
    d.x * u.x + d.y * u.y + d.z * u.z < z * tanV * 0.72 &&
    d.x * u.x + d.y * u.y + d.z * u.z > -z * tanV * floor
  );
}

/** How a pose fares against the hard rules. */
export interface ViewReport {
  /** Every subject framed and at least half its silhouette visible, and no wall at the lens. */
  valid: boolean;
  /** Worst subject's visible share. */
  visible: number;
  wall: number;
  score: number;
}

/** A prop this close in front of the lens spoils the picture, in metres. */
const PROP_CLOSE = 2.2;

/** Whether a piece of scenery sits right in front of the lens. */
function propInFace(eye: Point3, f: Point3, props: readonly Occluder[]): boolean {
  return props.some((o) => {
    const d = { x: o.x - eye.x, y: o.y - eye.y, z: o.z - eye.z };
    const ahead = d.x * f.x + d.y * f.y + d.z * f.z;
    return ahead > 0 && Math.hypot(d.x, d.y, d.z) - o.r < PROP_CLOSE;
  });
}

/** Whether the whole of a snail-sized subject (feet to hat) is inside the safe area. */
function wholeFramed(eye: Point3, pose: CameraPose, p: Point3, lens: Lens, floor = 0.6): boolean {
  return [-0.3, 0, 0.45].every((up) => framed(eye, pose, { ...p, y: p.y + up }, lens, floor));
}

/** The lens position a pose really ends up at. */
function eyeOf(pose: CameraPose, q: ViewQuery): Point3 {
  const eye = poseToPosition(pose);
  if (q.bounds) clampPoint(eye, q.bounds);
  return eye;
}

/** Checks a pose against the rules and scores it. */
export function judgeView(pose: CameraPose, q: ViewQuery): ViewReport {
  return judgeFrom(eyeOf(pose, q), pose, q);
}

/** Judges the picture actually on screen, from where the lens is and what it looks at. */
export function judgeCamera(eye: Point3, target: Point3, q: ViewQuery): ViewReport {
  const d = { x: eye.x - target.x, y: eye.y - target.y, z: eye.z - target.z };
  const distance = Math.max(0.1, Math.hypot(d.x, d.y, d.z));
  const pose = { target, distance, yaw: Math.atan2(d.z, d.x), pitch: Math.asin(d.y / distance) };
  return judgeFrom(eye, pose, q);
}

function judgeFrom(eye: Point3, pose: CameraPose, q: ViewQuery): ViewReport {
  if (q.sdf(eye.x, eye.y, eye.z) < 0.4 || inSphere(eye.x, eye.y, eye.z, q.occluders))
    return { valid: false, visible: 0, wall: 1, score: -100 };
  // Scenery the subject is standing inside cannot be avoided from anywhere.
  const near = q.occluders.filter(
    (o) => !q.subjects.some((p) => Math.hypot(p.x - o.x, p.y - o.y, p.z - o.z) < o.r),
  );
  const { f, r } = basis(pose);
  const shares = q.subjects.map((p) =>
    wholeFramed(eye, pose, p, q.lens, q.floor) ? silhouette(eye, p, r, q, near) : 0,
  );
  const visible = shares.length ? Math.min(...shares) : 1;
  const mean = shares.length ? shares.reduce((a, b) => a + b, 0) / shares.length : 1;
  const wall = wallShare(eye, pose, { ...q, occluders: near });
  const prop = propInFace(eye, f, near);
  const cliff = q.open ? cliffShare(eye, pose, q) : 0;
  const valid = visible >= 0.5 && wall <= MAX_WALL && cliff <= MAX_CLIFF && !prop;
  const score = (valid ? 20 : 0) + visible * 3 + mean * 3 - (wall + cliff) * 8 - (prop ? 3 : 0);
  return { valid, visible, wall, score };
}

/** The score of a pose (see {@link judgeView}). */
export function scoreView(pose: CameraPose, q: ViewQuery): number {
  return judgeView(pose, q).score;
}

const YAWS = [0, -0.35, 0.35, -0.8, 0.8, -1.4, 1.4, -2.2, 2.2, Math.PI];

/**
 * The offsets worth trying; `turn` bounds how far the yaw may swing. The `wide` set is for when
 * nothing else passes: any side, higher and further (never closer).
 */
export function candidates(turn: number, wide = false): ViewOffset[] {
  const out: ViewOffset[] = [];
  for (const yaw of YAWS) {
    if (!wide && Math.abs(yaw) > turn) continue;
    for (const pitch of wide ? [0.3, 0.6, 0.9, 1.25] : [0, 0.16, 0.36, 0.55])
      for (const scale of wide ? [0.65, 1, 1.35, 1.8, 2.4, 3.2] : [1, 1.35])
        out.push({ yaw, pitch, scale });
  }
  return out;
}

/** What it costs to depart from the authored pose. */
function penalty(o: ViewOffset): number {
  return Math.abs(o.yaw) * 0.35 + o.pitch * 1.2 + Math.abs(o.scale - 1) * 1.2;
}

/** How much better a new view must be before the shot changes its mind. */
const HYSTERESIS = 0.9;

/** Picks the best offset, sticking with `current` unless it fails or another is clearly better. */
export function pickOffset(
  pose: CameraPose,
  q: ViewQuery,
  turn: number,
  current: ViewOffset | null,
): ViewOffset {
  let best = current ?? NO_OFFSET;
  let report = judgeView(offsetPose(pose, best), q);
  let bestScore = report.score - penalty(best) + (current ? HYSTERESIS : 0);
  // A passing view that is already the authored one, or already chosen, needs no search.
  // A far fallback is only kept until something closer passes again.
  if (report.valid && (current !== null || best === NO_OFFSET) && best.scale <= 1.35) return best;
  for (const wide of [false, true]) {
    for (const c of candidates(turn, wide)) {
      const scale = Math.max(q.open ? 1 : 0, Math.min(c.scale, q.maxScale ?? c.scale));
      const raise = q.maxPitch === undefined ? c.pitch : Math.min(c.pitch, q.maxPitch - pose.pitch);
      const o = { ...c, scale, pitch: Math.max(0, raise) };
      // A candidate cannot score above this, so most need no rays at all.
      if (26 - penalty(o) <= bestScore) continue;
      const next = judgeView(offsetPose(pose, o), q);
      const score = next.score - penalty(o);
      if (score > bestScore) [best, bestScore, report] = [o, score, next];
    }
    if (report.valid) break;
  }
  if (!report.valid && q.subjects.length > 1)
    return pickOffset(pose, { ...q, subjects: q.subjects.slice(0, 1) }, turn, current);
  return best;
}

/** Seconds between re-checks of a running shot. */
const RECHECK = 0.3;

/** Remembers the chosen viewpoint per shot so the camera does not dither. */
export class ViewSolver {
  private key = '';
  private offset: ViewOffset | null = null;
  private since = 0;

  /** Forgets the chosen viewpoint (after a cut). */
  reset(): void {
    this.key = '';
  }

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
