import { loadContentPacks } from '@snails/core';
import { basePack } from '@snails/content-base';
import { describe, expect, it } from 'vitest';
import { knockbackTravel } from './knockback.js';

const { registries } = loadContentPacks([basePack]);

/** The playtest rule: a shove crosses a ledge 1-2 m away but never half the island. */
describe('knockback travel on flat ground', () => {
  it.each(['shell-bash', 'pepper-sneeze', 'dew-whirl'])('%s carries a snail 6-8 m', (id) => {
    const weapon = registries.weapons.get(`base:${id}`)!;
    const json = JSON.stringify(weapon.effects);
    const knockback = Math.max(...[...json.matchAll(/"knockback":(\d+)/g)].map((m) => +m[1]!));
    const lift = /"lift":([\d.]+)/.exec(json)?.[1];
    const travel = knockbackTravel({
      radius: 3,
      maxDamage: 0,
      knockback,
      falloff: 'flat',
      ...(lift ? { lift: +lift } : {}),
    });
    expect(travel).toBeGreaterThanOrEqual(6);
    expect(travel).toBeLessThanOrEqual(8.5);
  });
});
