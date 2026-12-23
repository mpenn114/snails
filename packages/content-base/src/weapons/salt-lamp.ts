import type { WeaponDefinition } from '@snails/core';

/**
 * Salt Lamp: marks a 10 m strip; a turn later four glowing salt patches sit on it for 3 turns,
 * salting every snail that lingers (4 damage per turn).
 */
export const saltLamp = {
  id: 'base:salt-lamp',
  name: 'Salt Lamp',
  category: 'special',
  description: 'Very relaxing. Unless you are a snail, in which case: run.',
  launch: { minSpeed: 3, maxSpeed: 18, gravityScale: 1, windScale: 0.5, projectileRadius: 0.2 },
  fuseSeconds: 0,
  effects: [
    {
      type: 'schedule',
      turns: 0,
      seconds: 2,
      line: { count: 4, length: 10 },
      telegraph: { radius: 1.5, style: 'strike' },
      effects: [{ type: 'spawn', spawn: { what: 'area', areaId: 'base:salt-patch' } }],
    },
  ],
  aiHint: { radius: 4, maxDamage: 12, knockback: 0 },
  ammo: 2,
  requiresTech: 'salt-mining',
} satisfies WeaponDefinition;
