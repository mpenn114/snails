import type { WeaponDefinition } from '@snails/core';

/**
 * Dew Whirl: a miniature weather event. Snails within 5 m of the landing point are sucked
 * towards it (into ledges, water, mines and barrels), and those already at the eye take a pop.
 */
export const dewWhirl = {
  id: 'base:dew-whirl',
  name: 'Dew Whirl',
  category: 'thrown',
  description: 'Sucks everyone together, holds its breath, then throws the lot sky high.',
  launch: { minSpeed: 3, maxSpeed: 17, gravityScale: 1, windScale: 1, projectileRadius: 0.25 },
  fuseSeconds: 0,
  effects: [
    { type: 'pull', radius: 6, strength: 11 },
    {
      type: 'schedule',
      turns: 0,
      seconds: 1,
      telegraph: { radius: 3.5, style: 'strike' },
      effects: [
        { type: 'damage', radius: 3.5, maxDamage: 45, knockback: 18, lift: 1.6, falloff: 'linear' },
      ],
    },
  ],
  aiHint: { radius: 3, maxDamage: 45, knockback: 18 },
  ammo: 1,
  requiresTech: 'eye-stalk-optics',
} satisfies WeaponDefinition;
