import type { Vec3 } from '../state/types.js';
import { findGround } from '../terrain/collision.js';
import type { SdfGrid } from '../terrain/sdf-grid.js';

const SNAIL_REST = 0.5;

/** Snail spawn position on the ground of `grid` for a trial spot. */
export function spawnOn(grid: SdfGrid, spot: { x: number; z: number }): Vec3 {
  const top = grid.worldSize().y;
  const hit = findGround(grid, { x: spot.x, y: top, z: spot.z }, top);
  return { x: spot.x, y: (hit?.point.y ?? 0) + SNAIL_REST, z: spot.z };
}
