import type { WeaponDefinition } from '@snails/core';

/**
 * Conker Splitter: a fused husk (2 s) that bursts into six bouncing conkers, each 10 damage
 * (r = 1.2 m). Bank it into a pit for a very bad day.
 */
export const conkerSplitter = {
  id: 'base:conker-splitter',
  name: 'Conker Splitter',
  category: 'bouncing',
  description: 'One conker goes in. Six come out. Playground rules apply.',
  launch: { minSpeed: 3, maxSpeed: 17, gravityScale: 1, windScale: 0.3, projectileRadius: 0.3 },
  fuseSeconds: 2,
  motion: { kind: 'bounce', restitution: 0.5, friction: 0.2, rollDrag: 0.35 },
  effects: [
    {
      type: 'spawn',
      spawn: { what: 'projectiles', weaponId: 'base:conker', count: 6, speed: 7, spread: 0.9 },
    },
  ],
  aiHint: { radius: 3, maxDamage: 26, knockback: 4 },
  ammo: 2,
  requiresTech: 'heavy-pebbles',
} satisfies WeaponDefinition;

/** One conker thrown out by the Conker Splitter (a sub-munition, never picked). */
export const conker = {
  id: 'base:conker',
  name: 'Conker',
  category: 'bouncing',
  hidden: true,
  launch: { minSpeed: 7, maxSpeed: 7, gravityScale: 1, windScale: 0.3, projectileRadius: 0.2 },
  fuseSeconds: 1.2,
  motion: { kind: 'bounce', restitution: 0.55, friction: 0.25, rollDrag: 0.5 },
  effects: [
    { type: 'carve', radius: 0.8, power: 9 },
    { type: 'damage', radius: 1.2, maxDamage: 10, knockback: 4, falloff: 'linear' },
  ],
  ammo: 0,
} satisfies WeaponDefinition;
