import { poseToPosition, type CameraPose, type Point3 } from './camera-pose.js';
import type { SdfSampler } from './camera-occlusion.js';
import { clamp } from './damping.js';

/** Lens and framing margin used to fit points on screen. */
export interface Lens {
  /** Vertical field of view in degrees. */
  fov: number;
  aspect: number;
}

/** Fraction of the half-screen points may occupy; the rest is HUD safe area. */
export const SAFE_MARGIN = 0.68;

/** Limits of a fitted pose. */
export interface FitOptions {
  yaw: number;
  pitch: number;
  lens: Lens;
  minDistance: number;
  maxDistance: number;
  /** Fraction of the half-screen to use (default {@link SAFE_MARGIN}). */
  margin?: number;
}

/** Centre of the axis-aligned box of some points (zero for none). */
export function centreOf(points: readonly Point3[]): Point3 {
  const out = { x: 0, y: 0, z: 0 };
  if (points.length === 0) return out;
  for (const k of ['x', 'y', 'z'] as const) {
    const vs = points.map((p) => p[k]);
    out[k] = (Math.min(...vs) + Math.max(...vs)) / 2;
  }
  return out;
}

/**
 * The closest pose at the given yaw and pitch that keeps every point inside the safe part of the
 * screen, looking at the centre of the points.
 */
export function fitPoints(points: readonly Point3[], o: FitOptions): CameraPose {
  const target = centreOf(points);
  const margin = o.margin ?? SAFE_MARGIN;
  const tanV = Math.tan((o.lens.fov * Math.PI) / 360) * margin;
  const tanH = tanV * o.lens.aspect;
  const cp = Math.cos(o.pitch);
  const sp = Math.sin(o.pitch);
  const fwd = { x: -Math.cos(o.yaw) * cp, y: -sp, z: -Math.sin(o.yaw) * cp };
  const right = { x: Math.sin(o.yaw), z: -Math.cos(o.yaw) };
  const up = { x: -Math.cos(o.yaw) * sp, y: cp, z: -Math.sin(o.yaw) * sp };
  let distance = o.minDistance;
  for (const p of points) {
    const d = { x: p.x - target.x, y: p.y - target.y, z: p.z - target.z };
    const depth = d.x * fwd.x + d.y * fwd.y + d.z * fwd.z;
    const r = Math.abs(d.x * right.x + d.z * right.z);
    const u = Math.abs(d.x * up.x + d.y * up.y + d.z * up.z);
    distance = Math.max(distance, r / tanH - depth, u / tanV - depth);
  }
  return { target, yaw: o.yaw, pitch: o.pitch, distance: clamp(distance, 0, o.maxDistance) };
}

/** Yaw of the horizontal direction from `a` to `b` (camera-offset convention). */
export function axisYaw(a: Point3, b: Point3): number {
  return Math.atan2(b.z - a.z, b.x - a.x);
}

/**
 * Three-quarter side view of the axis `from` → `to`, leaning towards the shooter's end. `side`
 * (+1 or -1) is chosen once per shot so the camera never crosses the axis.
 */
export function sideYaw(from: Point3, to: Point3, side: number, lean = 0.3): number {
  return axisYaw(from, to) + side * (Math.PI / 2 + lean);
}

/** True when no rock lies between the look-at point and the camera. */
export function hasClearView(pose: CameraPose, sdf: SdfSampler, steps = 14): boolean {
  const cam = poseToPosition(pose);
  const t = pose.target;
  for (let i = 3; i <= steps; i++) {
    const k = i / steps;
    const x = t.x + (cam.x - t.x) * k;
    const y = t.y + (cam.y - t.y) * k;
    const z = t.z + (cam.z - t.z) * k;
    if (sdf(x, y, z) < 0) return false;
  }
  return true;
}

/**
 * Picks the side of the axis whose view is unobstructed, preferring the one nearer the current
 * camera yaw.
 */
export function chooseSide(
  poseFor: (side: number) => CameraPose,
  currentYaw: number,
  sdf?: SdfSampler,
): number {
  const score = (side: number): number => {
    const pose = poseFor(side);
    const turn = Math.abs(
      Math.atan2(Math.sin(pose.yaw - currentYaw), Math.cos(pose.yaw - currentYaw)),
    );
    return turn + (sdf && !hasClearView(pose, sdf) ? 10 : 0);
  };
  return score(1) <= score(-1) ? 1 : -1;
}

/** Raises the pitch so the camera stays at least `clearance` above the water. */
export function keepAboveWater(pose: CameraPose, level: number, clearance = 1): CameraPose {
  const need = (level + clearance - pose.target.y) / Math.max(1, pose.distance);
  const min = Math.asin(clamp(need, -1, 1));
  if (pose.pitch < min) pose.pitch = min;
  return pose;
}
