import type { WeaponDefinition } from '@snails/core';

/**
 * Lettuce Wall: a seed packet that sprouts a 5 x 2 m bank of soil where it lands, for cover or
 * to box an enemy in. Grows across the line from the thrower and never buries a snail.
 */
export const lettuceWall = {
  id: 'base:lettuce-wall',
  name: 'Lettuce Wall',
  category: 'utility',
  description: 'Instant salad-based architecture. Hide behind it, or wall in your friends.',
  launch: {
    minSpeed: 3,
    maxSpeed: 16,
    gravityScale: 1,
    windScale: 0.4,
    projectileRadius: 0.2,
    fromBody: true,
  },
  fuseSeconds: 0,
  effects: [{ type: 'fill', width: 5, height: 2, thickness: 0.9 }],
  ammo: 2,
} satisfies WeaponDefinition;
