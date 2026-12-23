import type { WeaponDefinition } from '@snails/core';

/**
 * Frost Lettuce: 8 damage (r = 3 m) and everyone caught is chilled for 2 turns (crawl speed
 * x0.3, weaker jumps).
 */
export const frostLettuce = {
  id: 'base:frost-lettuce',
  name: 'Frost Lettuce',
  category: 'thrown',
  description: 'Crisp. Very crisp. Anyone nearby moves at the speed of regret.',
  launch: { minSpeed: 3, maxSpeed: 17, gravityScale: 1, windScale: 0.6, projectileRadius: 0.2 },
  fuseSeconds: 0,
  effects: [
    { type: 'damage', radius: 3, maxDamage: 30, knockback: 7, falloff: 'linear' },
    { type: 'status', statusId: 'base:chill', radius: 3, turns: 2 },
  ],
  ammo: 2,
  requiresTech: 'weather-vane',
} satisfies WeaponDefinition;
