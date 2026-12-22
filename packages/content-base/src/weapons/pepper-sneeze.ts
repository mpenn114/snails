import type { WeaponDefinition } from '@snails/core';

/**
 * Pepper Sneeze: a cone of pepper from the muzzle (modelled as a 2.2 m sphere 2.2 m ahead).
 * Little damage, an enormous shove: ledges and water do the rest. Carves nothing.
 */
export const pepperSneeze = {
  id: 'base:pepper-sneeze',
  name: 'Pepper Sneeze',
  category: 'melee',
  description: 'AH. AAH. AAACHOO. Point away from friends, towards ledges.',
  launch: { minSpeed: 1, maxSpeed: 1, gravityScale: 0, windScale: 0, projectileRadius: 0.1 },
  fuseSeconds: 0,
  melee: { reach: 2.2 },
  // The shove matters more than the sting.
  aiHint: { radius: 2.2, maxDamage: 20, knockback: 14 },
  effects: [
    {
      type: 'damage',
      radius: 2.2,
      maxDamage: 8,
      knockback: 14,
      falloff: 'flat',
      announce: false,
    },
  ],
  ammo: 2,
} satisfies WeaponDefinition;
