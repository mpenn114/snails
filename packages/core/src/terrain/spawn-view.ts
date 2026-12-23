import type { Vec3 } from '../state/types.js';
import { rayCast } from './collision.js';
import type { SdfGrid } from './sdf-grid.js';

/** Open ground (m) a close chase camera needs behind a snail. */
const BEHIND = 6;
/** Height (m) of the camera above the snail's eyes at that distance. */
const RAISE = 2;
/** Open sky (m) above a spawn. */
const SKY = 16;

/**
 * True when a snail standing on `p` and facing the middle of the map has open sky and room behind
 * it for a close camera. Used to choose spawns on maps with high ground.
 */
export function hasOpenView(grid: SdfGrid, p: Vec3): boolean {
  const size = grid.worldSize();
  const dx = p.x - size.x / 2;
  const dz = p.z - size.z / 2;
  const len = Math.hypot(dx, dz);
  const back = len > 0.5 ? { x: dx / len, z: dz / len } : { x: 1, z: 0 };
  const eyes = { x: p.x, y: p.y + 1.5, z: p.z };
  const level = { x: back.x, y: 0, z: back.z };
  const raised = { x: back.x * BEHIND, y: RAISE, z: back.z * BEHIND };
  return (
    !rayCast(grid, eyes, { x: 0, y: 1, z: 0 }, SKY) &&
    !rayCast(grid, eyes, level, BEHIND) &&
    !rayCast(grid, eyes, raised, Math.hypot(BEHIND, RAISE))
  );
}
