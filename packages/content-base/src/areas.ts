import type { AreaDefinition } from '@snails/core';

/** Goo splat: a sticky patch; anyone in it at turn start is slowed (`base:goo`) for a turn. */
export const gooSplat = {
  id: 'base:goo-splat',
  name: 'Goo Splat',
  defaultRadius: 2.5,
  defaultTurns: 2,
  applyStatus: { statusId: 'base:goo', turns: 1 },
} satisfies AreaDefinition;

/**
 * Puddle: water up to 0.9 m deep, capped at the lowest point of the rim around it. Settles into
 * the lowest terrain within its radius; on flat ground it is only a thin film (nobody drowns),
 * in a genuine dip (a snail resting on the floor is 0.5 m up) snails below the surface drown;
 * salt is put out for snails touching it. Lasts 3 turns.
 */
export const puddle = {
  id: 'base:puddle',
  name: 'Puddle',
  defaultRadius: 2.5,
  defaultTurns: 3,
  waterDepth: 0.9,
  drowns: true,
  extinguishes: ['base:salt'],
} satisfies AreaDefinition;

/**
 * Spore cloud: poisonous spores, 4 m radius, 6 damage to every snail inside at each turn start
 * (shells do not help), lingering 3 turns and drifting downwind 1 m per unit of wind strength.
 */
export const sporeCloud = {
  id: 'base:spore-cloud',
  name: 'Spore Cloud',
  defaultRadius: 4,
  defaultTurns: 3,
  perTurnDamage: 6,
  windDrift: 1,
} satisfies AreaDefinition;

/** Acid cloud: stings for 3 and eats the ground, three small craters each turn start. */
export const acidCloud = {
  id: 'base:acid-cloud',
  name: 'Acid Rain',
  defaultRadius: 3,
  defaultTurns: 3,
  perTurnDamage: 3,
  erode: { radius: 0.9, drips: 3, power: 8 },
} satisfies AreaDefinition;

/** Salt patch: whoever stands in it at a turn start is salted. */
export const saltPatch = {
  id: 'base:salt-patch',
  name: 'Salt Patch',
  defaultRadius: 1.4,
  defaultTurns: 3,
  applyStatus: { statusId: 'base:salt', turns: 1 },
} satisfies AreaDefinition;

/** Base-game lingering areas. */
export const areas: AreaDefinition[] = [gooSplat, puddle, sporeCloud, acidCloud, saltPatch];
