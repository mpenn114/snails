import type { WeaponDefinition } from '@snails/core';

/**
 * Pepper Sneeze: a blast of pepper right at the muzzle that barely stings but flings every snail
 * within 3 m away. The finisher for anyone standing near water or a ledge. Carves nothing.
 */
export const pepperSneeze = {
  id: 'base:pepper-sneeze',
  name: 'Pepper Sneeze',
  category: 'melee',
  description: 'AH. AAH. AAACHOO. Point away from friends, towards ledges.',
  launch: { minSpeed: 1, maxSpeed: 1, gravityScale: 0, windScale: 0, projectileRadius: 0.1 },
  fuseSeconds: 0,
  melee: { reach: 0.6 },
  // The shove matters more than the sting.
  aiHint: { radius: 3, maxDamage: 15, knockback: 24 },
  effects: [
    {
      type: 'damage',
      radius: 3,
      maxDamage: 15,
      knockback: 24,
      falloff: 'flat',
      announce: false,
    },
  ],
  ammo: 1,
} satisfies WeaponDefinition;
