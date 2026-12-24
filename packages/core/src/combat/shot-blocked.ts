import type { WeaponDefinition } from '../content/types.js';
import { distance } from '../math/vec3.js';
import type { Aim, Vec3, Wind } from '../state/types.js';
import { sphereSweep } from '../terrain/collision.js';
import type { SdfGrid } from '../terrain/sdf-grid.js';
import { predictTrajectory } from './combat.js';

/** Height of the eyes above the snail's position (metres). */
export const LAUNCH_HEIGHT = 1.25;

/** A shot that meets rock within this distance of the eyes is refused (metres). */
export const BLOCKED_NEAR_METRES = 2.5;

/** The parts of a weapon the blocked-shot rule reads. */
export type SightedWeapon = Pick<WeaponDefinition, 'launch' | 'motion' | 'melee'>;

/**
 * Where a player's aimed shot leaves from: the eyes, so it goes where they look. Weapons made
 * to dig, drop or stick close by (`fromBody`) and melee leave from the body as ever.
 */
export function sightOrigin(position: Vec3, weapon: SightedWeapon): Vec3 {
  if (weapon.melee || weapon.launch.fromBody) return position;
  return { x: position.x, y: position.y + LAUNCH_HEIGHT, z: position.z };
}

/**
 * True when a shot from the eyes would hit rock right beside the shooter, so firing it would
 * only hurt them. Only the first {@link BLOCKED_NEAR_METRES} are looked at, so it reveals
 * nothing about where a shot lands. Melee weapons and weapons launched from the body (made to
 * dig, drop or stick close by) are never blocked. Pure.
 * @param terrain - Match terrain.
 * @param position - The shooter's snail position.
 * @param facing - World yaw of the shot.
 */
export function shotBlocked(
  terrain: SdfGrid,
  position: Vec3,
  facing: number,
  aim: Aim,
  weapon: SightedWeapon,
  wind: Wind,
): boolean {
  if (weapon.melee || weapon.launch.fromBody) return false;
  const radius = weapon.launch.projectileRadius;
  const eye = sightOrigin(position, weapon);
  if (sphereSweep(terrain, position, eye, radius)) return true;
  const path = predictTrajectory(eye, facing, aim, weapon.launch, wind, 120, 1, weapon.motion);
  let from = eye;
  for (const to of path) {
    if (sphereSweep(terrain, from, to, radius)) return true;
    if (distance(to, eye) > BLOCKED_NEAR_METRES) return false;
    from = to;
  }
  return false;
}
