import { describe, expect, it } from 'vitest';
import type { WeaponDefinition } from '@snails/core';
import { weapons } from '@snails/content-base';
import { damageSpecs } from '../targeting/index.js';
import { chooseArsenal } from './weapon-plan.js';

const byId = (id: string): WeaponDefinition => weapons.find((w) => w.id === `base:${id}`)!;

describe('CPU arsenal', () => {
  it('rotates through the weapons beyond the best ones', () => {
    const seen = new Set<string>();
    for (let turn = 0; turn < 30; turn++) {
      const picked = chooseArsenal(weapons, 4, turn);
      expect(picked).toHaveLength(4);
      picked.forEach((w) => seen.add(w.id));
    }
    expect(seen.size).toBe(weapons.length);
  });

  it('values delayed weapons through their AI hint', () => {
    for (const id of ['conker-splitter', 'seed-pod-mine', 'egg-timer', 'salt-lamp', 'acid-rain']) {
      expect(damageSpecs(byId(id))[0]?.maxDamage).toBeGreaterThan(0);
    }
  });
});
