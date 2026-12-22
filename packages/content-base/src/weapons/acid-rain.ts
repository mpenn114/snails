import type { WeaponDefinition } from '@snails/core';

/**
 * Acid Rain: a green cloud (r = 3 m, 3 turns) that stings for 3 damage a turn and nibbles the
 * ground away, turning cover into holes.
 */
export const acidRain = {
  id: 'base:acid-rain',
  name: 'Acid Rain',
  category: 'area',
  description: 'A cloud with attitude. It dissolves hats, hills and anything under them.',
  launch: { minSpeed: 3, maxSpeed: 18, gravityScale: 1, windScale: 1.5, projectileRadius: 0.2 },
  fuseSeconds: 0,
  effects: [{ type: 'spawn', spawn: { what: 'area', areaId: 'base:acid-cloud' } }],
  aiHint: { radius: 3, maxDamage: 14, knockback: 0 },
  ammo: 1,
  requiresTech: 'beetle-calls',
} satisfies WeaponDefinition;
