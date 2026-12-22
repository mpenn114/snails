import { describe, expect, it } from 'vitest';
import { computeAwards, MAX_AWARDS, pickMvp } from './awards';
import type { SnailStats } from './tracker-types';

const snail = (id: string, over: Partial<SnailStats> = {}): SnailStats => ({
  snailId: id,
  name: id,
  teamId: 't',
  damageDealt: 0,
  damageTaken: 0,
  selfDamage: 0,
  friendlyDamage: 0,
  kills: 0,
  deaths: 0,
  drowned: 0,
  shots: 0,
  hits: 0,
  bestShot: 0,
  longestHit: 0,
  worstSelfOwn: 0,
  distance: 0,
  crates: 0,
  healed: 0,
  ...over,
});

describe('awards', () => {
  it('picks the MVP from damage, kills and self-harm', () => {
    const best = snail('b', { damageDealt: 80, kills: 1 });
    expect(pickMvp([snail('a', { damageDealt: 100, selfDamage: 40 }), best])).toBe(best);
    expect(pickMvp([])).toBeNull();
  });

  it('only gives awards somebody earned, capped', () => {
    const none = computeAwards([snail('a')]);
    expect(none.map((a) => a.id)).toEqual(['peace']);
    const busy = computeAwards([
      snail('a', {
        damageDealt: 90,
        kills: 2,
        bestShot: 60,
        shots: 2,
        hits: 1,
        distance: 12.34,
        drowned: 1,
        worstSelfOwn: 10,
        longestHit: 20,
      }),
      snail('b', { damageTaken: 50 }),
    ]);
    expect(busy).toHaveLength(MAX_AWARDS);
    expect(busy.find((a) => a.id === 'aim')?.value).toBe('50%');
    expect(busy.find((a) => a.id === 'crawl')?.value).toBe('12.3 m');
  });
});
