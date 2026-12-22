import { describe, expect, it } from 'vitest';
import { weapons } from '@snails/content-base';
import { weaponBlurb, weaponStats, weaponTab } from './weapon-stats';

const byId = (id: string) => {
  const w = weapons.find((x) => x.id === id);
  if (!w) throw new Error(id);
  return w;
};

describe('weaponStats', () => {
  it('reads nested scheduled effects and the hit count', () => {
    expect(weaponStats(byId('base:beetle-barrage'))).toMatchObject({ damage: 18, hits: 6 });
  });

  it('has a blurb for every base weapon', () => {
    expect(weapons.filter((w) => !weaponBlurb(w.id)).map((w) => w.id)).toEqual([]);
  });

  it('files every category under a tab', () => {
    expect(weaponTab('melee')).toBe('close');
    expect(weaponTab('digger')).toBe('close');
    expect(weaponTab('utility')).toBe('special');
    expect(weaponTab('bouncing')).toBe('blast');
  });
});
