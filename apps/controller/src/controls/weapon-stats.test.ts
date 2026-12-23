import { describe, expect, it } from 'vitest';
import { weapons } from '@snails/content-base';
import { weaponStats, weaponTab } from './weapon-stats';

const byId = (id: string) => {
  const w = weapons.find((x) => x.id === id);
  if (!w) throw new Error(id);
  return w;
};

describe('weaponStats', () => {
  it('reads nested scheduled effects and the hit count', () => {
    expect(weaponStats(byId('base:beetle-barrage'))).toMatchObject({ damage: 30, hits: 6 });
  });

  it('follows sub-munitions, clouds and salt patches', () => {
    expect(weaponStats(byId('base:conker-splitter'))).toMatchObject({ damage: 18, hits: 6 });
    expect(weaponStats(byId('base:acid-rain'))).toMatchObject({ damage: 3, perTurn: true });
    expect(weaponStats(byId('base:salt-lamp'))).toMatchObject({ damage: 4, perTurn: true });
    expect(weaponStats(byId('base:lettuce-wall'))).toMatchObject({ damage: 0, radius: 0 });
    expect(weaponStats(byId('base:dew-whirl'))).toMatchObject({ radius: 5 });
  });

  it('has a description for every base weapon', () => {
    expect(weapons.filter((w) => !w.description).map((w) => w.id)).toEqual([]);
  });

  it('files every category under a tab', () => {
    expect(weaponTab('melee')).toBe('close');
    expect(weaponTab('digger')).toBe('close');
    expect(weaponTab('utility')).toBe('special');
    expect(weaponTab('bouncing')).toBe('blast');
  });
});
