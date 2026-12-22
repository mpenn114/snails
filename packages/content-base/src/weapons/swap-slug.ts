import type { WeaponDefinition } from '@snails/core';

/**
 * Swap Slug: swaps places with the snail nearest the impact (within 2 m). No damage; get a
 * rival under your own barrage, or yourself out of a puddle.
 */
export const swapSlug = {
  id: 'base:swap-slug',
  name: 'Swap Slug',
  category: 'utility',
  description: 'Change places with a friend. Or an enemy. Especially an enemy by a cliff.',
  launch: { minSpeed: 3, maxSpeed: 20, gravityScale: 1, windScale: 0.4, projectileRadius: 0.2 },
  fuseSeconds: 0,
  effects: [{ type: 'move', mode: 'swap', radius: 2 }],
  ammo: 1,
  requiresTech: 'hop-training',
} satisfies WeaponDefinition;
