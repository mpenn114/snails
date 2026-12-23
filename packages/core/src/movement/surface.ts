/**
 * Geometry queries for snail movement: a snail is a sphere resting on the signed distance field.
 * Pure functions of the terrain, so movement stays deterministic.
 */
import { add, scale } from '../math/vec3.js';
import type { Vec3 } from '../state/types.js';
import { rayCast, type SdfQuery } from '../terrain/collision.js';

/** How far into the rest radius a snail may sit before it counts as overlapping. */
export const SKIN = 0.04;
/** Depenetration iterations per move. */
const PUSH_STEPS = 5;
/** Smallest step while marching down to the ground, metres. */
const MIN_MARCH = 0.04;

/** The vertical axis. */
export const UP: Vec3 = { x: 0, y: 1, z: 0 };

/** Pushes a sphere of radius `r` at `p` out of the terrain along the surface normal. */
export function pushOut(grid: SdfQuery, p: Vec3, r: number): Vec3 {
  let q = p;
  for (let i = 0; i < PUSH_STEPS; i++) {
    const d = grid.sampleLinear(q);
    if (d >= r - SKIN / 2) return q;
    const n = grid.normal(q);
    if (n.x === 0 && n.y === 0 && n.z === 0) return add(q, scale(UP, r - d));
    q = add(q, scale(n, r - d));
  }
  return q;
}

/** True when a sphere of radius `r` at `p` is clear of the terrain (within the skin). */
export function isFree(grid: SdfQuery, p: Vec3, r: number): boolean {
  return grid.sampleLinear(p) >= r - SKIN * 2;
}

/**
 * Lowers a sphere at `p` until it rests on the terrain, at most `maxDrop` metres down.
 * Returns the resting centre, or null when there is nothing to rest on within reach.
 */
export function dropToRest(grid: SdfQuery, p: Vec3, r: number, maxDrop: number): Vec3 | null {
  const floor = p.y - maxDrop;
  let y = p.y;
  let prev = y;
  for (;;) {
    const d = grid.sampleLinear({ x: p.x, y, z: p.z });
    if (d <= r) break;
    if (y <= floor) return null;
    prev = y;
    y = Math.max(floor, y - Math.max(d - r, MIN_MARCH));
  }
  let lo = y;
  let hi = prev;
  for (let i = 0; i < 6 && hi > lo; i++) {
    const mid = (lo + hi) / 2;
    if (grid.sampleLinear({ x: p.x, y: mid, z: p.z }) <= r) lo = mid;
    else hi = mid;
  }
  return { x: p.x, y: hi, z: p.z };
}

const RING = Array.from({ length: 8 }, (_, i) => {
  const a = (i * Math.PI) / 4;
  return { x: Math.cos(a), y: 0, z: Math.sin(a) };
});
/** Reach of the rays that detect a hole, metres, and how many must hit. */
const HOLE_REACH = 2.5;
const HOLE_HITS = 5;

/** True when terrain closes in around `p`: the snail sits in a pit, shaft or crevice. */
export function isHemmedIn(grid: SdfQuery, p: Vec3): boolean {
  let hits = 0;
  let left = RING.length;
  for (const dir of RING) {
    if (rayCast(grid, p, dir, HOLE_REACH)) hits++;
    left--;
    if (hits >= HOLE_HITS) return true;
    if (hits + left < HOLE_HITS) return false;
  }
  return false;
}

/**
 * True when the ground under `ahead` is more than `drop` metres below a snail of radius `r`
 * standing at height `y`, or lies under the water.
 */
export function isDeadlyDrop(
  grid: SdfQuery,
  ahead: Vec3,
  r: number,
  drop: number,
  waterLevel: number,
): boolean {
  const hit = rayCast(grid, ahead, { x: 0, y: -1, z: 0 }, r + drop);
  if (!hit) return true;
  return hit.distance > 0 && hit.point.y < waterLevel;
}
