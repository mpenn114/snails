import { describe, expect, it } from 'vitest';
import { HAT_IDS } from '@snails/render';
import { ACHIEVEMENTS, award } from './achievements';
import { HAT_RULES, hatOpen } from './hat-locks';
import { medalSvg } from './icons';
import { addTally, emptyProfile, emptyTally, favouriteWeapon } from './model';
import { loadProfile, saveProfile } from './store';

const win = { ...emptyTally(), ended: true, won: true, shots: 2, weapons: { a: 1, b: 3 } };

describe('profile rules', () => {
  it('adds a finished match to the lifetime numbers', () => {
    const s = addTally(emptyProfile().stats, { ...win, damage: 80, longestShot: 12 });
    expect([s.matches, s.wins, s.damage, s.longestShot]).toEqual([1, 1, 80, 12]);
    expect(favouriteWeapon(s)).toBe('b');
  });

  it('does not count an unfinished match', () => {
    expect(addTally(emptyProfile().stats, emptyTally()).matches).toBe(0);
  });

  it('unlocks each achievement once', () => {
    const first = award(emptyProfile(), win, 0, 0);
    expect(first.fresh.map((a) => a.id)).toContain('first-win');
    expect(award(first.profile, win, 0, 0).fresh.map((a) => a.id)).not.toContain('first-win');
  });

  it('has about 25 achievements with distinct ids, names and icons', () => {
    expect(ACHIEVEMENTS).toHaveLength(25);
    for (const key of ['id', 'name'] as const)
      expect(new Set(ACHIEVEMENTS.map((a) => a[key])).size).toBe(25);
    expect(new Set(ACHIEVEMENTS.map((a) => medalSvg(a.id))).size).toBe(25);
  });

  it('locks only real hats behind real goals', () => {
    for (const [hat, rule] of Object.entries(HAT_RULES)) {
      expect(HAT_IDS as readonly string[]).toContain(hat);
      if ('achievement' in rule) expect(ACHIEVEMENTS.map((a) => a.id)).toContain(rule.achievement);
    }
    expect(hatOpen('tophat', [], 0)).toBe(true);
    expect(hatOpen('crown', [], 99)).toBe(false);
    expect(hatOpen('crown', ['five-wins'], 0)).toBe(true);
    expect(hatOpen('graduation', [], 24)).toBe(true);
  });

  it('survives unreadable storage and round-trips', () => {
    let raw = 'not json';
    const store = { getItem: () => raw, setItem: (_: string, v: string) => void (raw = v) };
    expect(loadProfile(store)).toEqual(emptyProfile());
    saveProfile({ ...emptyProfile(), unlocked: ['kill'] }, store);
    expect(loadProfile(store).unlocked).toEqual(['kill']);
  });
});
