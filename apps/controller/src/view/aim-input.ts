import type { AimHintInput } from '@snails/render';
import type { WeaponDefinition } from '@snails/core';

import { START_ANGLE, START_POWER } from '../controls/aim-memory';

/** Aim used before the player has dragged this turn and the snapshot knows none. */
export const DEFAULT_LOCAL_AIM = { angle: START_ANGLE, power: START_POWER } as const;

/** Where the aim of a snail comes from, best first: the local drag, the snapshot, the default. */
export function resolveAim(
  local: { angle: number; power: number; facing?: number } | null,
  snapshotAim: { angle: number; power: number } | undefined,
): { angle: number; power: number; facing?: number } {
  return local ?? (snapshotAim?.power ? snapshotAim : DEFAULT_LOCAL_AIM);
}

/**
 * Aim-hint input for the local player's snail from the selected weapon's own data (launch
 * spec, motion, melee reach), so drills, melee and missiles preview like they fly. Null when
 * the weapon is unknown or has no trajectory to preview (the rope).
 */
export function aimHintInput(
  snailId: string,
  weapon: Pick<WeaponDefinition, 'launch' | 'motion' | 'melee' | 'category'> | undefined,
  aim: { angle: number; power: number; facing?: number },
): AimHintInput | null {
  if (!weapon) return null;
  // A rope (one fixed speed) has no arc to preview; thrown utilities do.
  const { minSpeed, maxSpeed } = weapon.launch;
  if (weapon.category === 'utility' && maxSpeed <= minSpeed) return null;
  return {
    snailId,
    launch: weapon.launch,
    ...(weapon.motion ? { motion: weapon.motion } : {}),
    ...(weapon.melee ? { melee: weapon.melee } : {}),
    angle: aim.angle,
    power: aim.power,
    ...(aim.facing === undefined ? {} : { facing: aim.facing }),
  };
}
