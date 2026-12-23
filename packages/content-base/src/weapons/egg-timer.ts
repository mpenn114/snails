import type { WeaponDefinition } from '@snails/core';

/**
 * Egg Timer: a ticking egg that sticks to a snail (within 1.1 m) or the ground and goes off
 * after two turns: 40 damage, r = 3 m. The snail it sticks to carries the problem with it.
 */
export const eggTimer = {
  id: 'base:egg-timer',
  name: 'Egg Timer',
  category: 'thrown',
  description: 'Sticks to whoever it hits. They now have two turns to make new friends.',
  launch: { minSpeed: 3, maxSpeed: 15, gravityScale: 1, windScale: 0.4, projectileRadius: 0.2 },
  fuseSeconds: 0,
  effects: [
    {
      type: 'schedule',
      turns: 2,
      stick: true,
      telegraph: { radius: 3, style: 'strike' },
      effects: [
        { type: 'carve', radius: 2, power: 20 },
        { type: 'damage', radius: 4, maxDamage: 75, knockback: 14, falloff: 'linear' },
      ],
    },
  ],
  aiHint: { radius: 2.5, maxDamage: 60, knockback: 10 },
  ammo: 1,
  requiresTech: 'egg-hunt',
} satisfies WeaponDefinition;
