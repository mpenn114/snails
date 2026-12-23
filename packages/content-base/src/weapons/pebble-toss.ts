import type { WeaponDefinition } from '@snails/core';

/** Pebble Toss: a plain stone lobbed with power control. 40 damage on a direct hit, falling to none at 3.5 m. */
export const pebbleToss = {
  id: 'base:pebble-toss',
  name: 'Pebble Toss',
  category: 'projectile',
  description: 'Old reliable. A rock. You throw it. Physics does the rest.',
  launch: { minSpeed: 3, maxSpeed: 20, gravityScale: 1, windScale: 1, projectileRadius: 0.15 },
  fuseSeconds: 0,
  effects: [
    { type: 'carve', radius: 1.5, power: 15 },
    { type: 'damage', radius: 3.5, maxDamage: 40, knockback: 9, falloff: 'linear' },
  ],
  ammo: 'infinite',
} satisfies WeaponDefinition;
