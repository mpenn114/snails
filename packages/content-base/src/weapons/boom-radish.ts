import type { WeaponDefinition } from '@snails/core';

/**
 * Boom Radish: dynamite for gardeners. Drop it at your feet, then crawl away: it goes off five
 * seconds later with a huge blast (75 direct, r = 4.5 m) and a big crater.
 */
export const boomRadish = {
  id: 'base:boom-radish',
  name: 'Boom Radish',
  category: 'special',
  description: 'Very spicy. Plant it, then be somewhere else. You have five seconds.',
  launch: {
    minSpeed: 1,
    maxSpeed: 2,
    gravityScale: 1,
    windScale: 0,
    projectileRadius: 0.25,
    fromBody: true,
  },
  fuseSeconds: 0,
  effects: [
    {
      type: 'schedule',
      turns: 0,
      seconds: 5,
      telegraph: { radius: 4.5, style: 'radish' },
      effects: [
        { type: 'carve', radius: 3.5, power: 60 },
        { type: 'damage', radius: 4.5, maxDamage: 75, knockback: 13, falloff: 'linear' },
      ],
    },
  ],
  aiHint: { radius: 4.5, maxDamage: 75, knockback: 13 },
  ammo: 1,
} satisfies WeaponDefinition;
