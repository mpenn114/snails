import type { WeaponDefinition } from '@snails/core';

/**
 * Seed Pod Mine: stays where it lands, arms at the next turn, lasts 6 turns. A snail coming
 * within 1.5 m makes it beep for 1.5 s, then it pops (30 damage, r = 2 m). Scuttle!
 */
export const seedPodMine = {
  id: 'base:seed-pod-mine',
  name: 'Seed Pod Mine',
  category: 'thrown',
  description: 'A grumpy seed pod. It waits. It beeps. It goes off.',
  launch: { minSpeed: 3, maxSpeed: 14, gravityScale: 1, windScale: 0.4, projectileRadius: 0.2 },
  fuseSeconds: 0,
  effects: [
    {
      type: 'mine',
      triggerRadius: 1.5,
      armTurns: 1,
      turns: 6,
      effects: [
        { type: 'carve', radius: 1.2, power: 12 },
        { type: 'damage', radius: 2, maxDamage: 30, knockback: 8, falloff: 'linear' },
      ],
    },
  ],
  aiHint: { radius: 2.5, maxDamage: 26, knockback: 6 },
  ammo: 2,
  requiresTech: 'spiked-whorl',
} satisfies WeaponDefinition;
