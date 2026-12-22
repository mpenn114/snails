import type { WeaponDefinition } from '@snails/core';

/**
 * Dew Whirl: a miniature weather event. Snails within 5 m of the landing point are sucked
 * towards it (into ledges, water, mines and barrels), and those already at the eye take a pop.
 */
export const dewWhirl = {
  id: 'base:dew-whirl',
  name: 'Dew Whirl',
  category: 'thrown',
  description: 'A tiny, rude tornado. Everyone gets closer, whether they like it or not.',
  launch: { minSpeed: 3, maxSpeed: 17, gravityScale: 1, windScale: 1, projectileRadius: 0.25 },
  fuseSeconds: 0,
  effects: [
    { type: 'pull', radius: 5, strength: 9 },
    { type: 'damage', radius: 2.5, maxDamage: 30, knockback: 0, falloff: 'linear' },
  ],
  aiHint: { radius: 3, maxDamage: 14, knockback: 8 },
  ammo: 1,
  requiresTech: 'eye-stalk-optics',
} satisfies WeaponDefinition;
