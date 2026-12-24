import { sightOrigin, type SightedWeapon } from '../combat/shot-blocked.js';
import { facingToward } from '../entities/snail.js';
import type { Snail, Team, Vec3 } from '../state/types.js';
import { sphereSweep, type SdfQuery } from '../terrain/collision.js';

/** A snail starts looking somewhere it can see at least this far (metres). */
export const START_VIEW_METRES = 8;

/** Directions tried between straight ahead and straight back. */
const STEPS = 12;

const EYES: SightedWeapon = {
  launch: { minSpeed: 0, maxSpeed: 0, gravityScale: 1, windScale: 0, projectileRadius: 0.2 },
};

/** How far (metres, up to the wanted view) a snail at `at` sees along world yaw `yaw`. */
export function viewDistance(terrain: SdfQuery, at: Vec3, yaw: number): number {
  const eye = sightOrigin(at, EYES);
  const end = {
    x: eye.x + Math.cos(yaw) * START_VIEW_METRES,
    y: eye.y,
    z: eye.z - Math.sin(yaw) * START_VIEW_METRES,
  };
  return (sphereSweep(terrain, eye, end, 0.2)?.t ?? 1) * START_VIEW_METRES;
}

/**
 * The yaw nearest to `wanted` along which the snail sees far enough, so no turn opens with a wall
 * in the player's face; the longest view when none is far enough.
 */
export function openFacing(terrain: SdfQuery, at: Vec3, wanted: number): number {
  let best = { yaw: wanted, seen: viewDistance(terrain, at, wanted) };
  for (let i = 1; i <= STEPS && best.seen < START_VIEW_METRES; i++) {
    for (const side of [1, -1]) {
      const yaw = wanted + (side * i * Math.PI) / STEPS;
      const seen = viewDistance(terrain, at, yaw);
      if (seen > best.seen) best = { yaw, seen };
    }
  }
  return Math.atan2(Math.sin(best.yaw), Math.cos(best.yaw));
}

/** Turns every snail towards the middle of its enemies, or the nearest direction with a view. */
export function faceEnemies(teams: readonly Team[], terrain: SdfQuery): void {
  for (const team of teams) {
    const enemies: Snail[] = teams.filter((t) => t.id !== team.id).flatMap((t) => t.snails);
    if (enemies.length === 0) continue;
    const middle = { x: 0, y: 0, z: 0 };
    for (const e of enemies) {
      middle.x += e.position.x / enemies.length;
      middle.z += e.position.z / enemies.length;
    }
    for (const s of team.snails)
      s.facing = openFacing(terrain, s.position, facingToward(s.position, middle));
  }
}
