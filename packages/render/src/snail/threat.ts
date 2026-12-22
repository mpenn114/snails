/** Picks which flying projectile a snail watches, and how scary it is. */
import type { Threat } from '../snail-mesh.js';
import type { ThreatView } from './mood.js';

/** Projectiles within this distance (m) catch the eye. */
export const WATCH_RANGE = 16;
/** Incoming projectiles within this distance (m) frighten. */
export const FEAR_RANGE = 9;

/** The nearest watched projectile in the snail's local frame, or null. */
export function nearestThreat(
  at: { x: number; y: number; z: number },
  facing: number,
  threats: readonly Threat[],
): ThreatView | null {
  let best: ThreatView | null = null;
  let bestD = WATCH_RANGE;
  for (const t of threats) {
    const dx = t.position.x - at.x;
    const dy = t.position.y - (at.y + 0.8);
    const dz = t.position.z - at.z;
    const d = Math.hypot(dx, dy, dz);
    if (d >= bestD) continue;
    bestD = d;
    const closing = -(dx * t.velocity.x + dy * t.velocity.y + dz * t.velocity.z) > 0;
    // Local frame: +X is the facing direction (a rotation about +Y by `facing`).
    const lx = dx * Math.cos(facing) - dz * Math.sin(facing);
    const lz = dx * Math.sin(facing) + dz * Math.cos(facing);
    best = {
      yaw: Math.atan2(lz, lx),
      pitch: Math.atan2(dy, Math.hypot(lx, lz)),
      fear: closing ? Math.max(0, 1 - d / FEAR_RANGE) : 0,
    };
  }
  return best;
}
