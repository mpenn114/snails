import { describe, expect, it } from 'vitest';
import type { GameSnapshot, SimEvent } from '@snails/core';
import { topAnnouncement } from './announcer';
import { MatchTracker } from './tracker';
import type { Moment, Roster } from './tracker-types';

const roster: Roster = {
  teams: [
    { id: 'a', name: 'Reds', colour: '#e5283f' },
    { id: 'b', name: 'Blues', colour: '#1a46c8' },
  ],
  snails: [
    { id: 'a1', name: 'Al', teamId: 'a' },
    { id: 'a2', name: 'Ari', teamId: 'a' },
    { id: 'b1', name: 'Bo', teamId: 'b' },
    { id: 'b2', name: 'Bea', teamId: 'b' },
  ],
};

const snail = (id: string, x: number, health = 100) => ({
  id,
  name: id,
  position: { x, y: 0, z: 0 },
  health,
  alive: true,
  grounded: true,
});

const snap = (positions: Record<string, number>, active = 'a1'): GameSnapshot =>
  ({
    turn: { activeSnailId: active },
    teams: ['a', 'b'].map((t) => ({
      id: t,
      snails: Object.entries(positions)
        .filter(([id]) => id.startsWith(t))
        .map(([id, x]) => snail(id, x)),
    })),
  }) as unknown as GameSnapshot;

const fired = (snailId: string): SimEvent =>
  ({ type: 'projectileFired', snailId, weaponId: 'base:pebble-toss' }) as SimEvent;
const boom = (x: number): SimEvent =>
  ({ type: 'explosion', position: { x, y: 0, z: 0 }, radius: 3, weaponId: 'w' }) as SimEvent;
const hurt = (snailId: string, amount: number, from: string | null): SimEvent => ({
  type: 'snailDamaged',
  snailId,
  amount,
  remaining: 1,
  sourceSnailId: from,
  cause: 'explosion',
});
const died = (snailId: string, cause: 'explosion' | 'drown' = 'explosion'): SimEvent => ({
  type: 'snailDied',
  snailId,
  teamId: snailId[0] as string,
  cause,
});
const end: SimEvent = { type: 'turnEnded', teamId: 'a', turnNumber: 1 };

const say = (m: readonly Moment[]): string[] =>
  m.flatMap((x) => (x.type === 'announce' ? [x.situation] : []));

const make = (): MatchTracker => {
  const t = new MatchTracker(roster);
  t.snapshot(snap({ a1: 0, a2: 2, b1: 30, b2: 33 }));
  return t;
};

describe('MatchTracker', () => {
  it('credits damage, kills, first blood and accuracy', () => {
    const t = make();
    const m = t.events([
      fired('a1'),
      boom(30),
      hurt('b1', 60, 'a1'),
      died('b1'),
      hurt('b2', 20, 'a1'),
      end,
    ]);
    expect(say(m)).toEqual(['firstBlood', 'lastSnail', 'longShot']);
    expect(topAnnouncement(m)?.situation).toBe('lastSnail');
    expect(m.find((x) => x.type === 'damage')).toMatchObject({ amount: 60, critical: true });
    expect(m.find((x) => x.type === 'kill')).toMatchObject({ killerId: 'a1', victimId: 'b1' });
    expect(t.stats.get('a1')).toMatchObject({
      damageDealt: 80,
      kills: 1,
      shots: 1,
      hits: 1,
      bestShot: 80,
      longestHit: 30,
    });
  });

  it('calls a multi-kill and a drowning', () => {
    const t = make();
    const m = t.events([
      fired('a1'),
      hurt('b1', 100, 'a1'),
      died('b1'),
      { type: 'snailDrowned', snailId: 'b2' },
      died('b2', 'drown'),
      end,
    ]);
    expect(say(m)).toContain('multiKill');
    expect(say(m)).toContain('drowned');
    expect(t.stats.get('a1')?.kills).toBe(2);
    expect(t.stats.get('b2')?.drowned).toBe(1);
  });

  it('judges self-hits, friendly fire and misses', () => {
    const t = make();
    expect(say(t.events([fired('a1'), boom(0), hurt('a1', 25, 'a1'), end]))).toEqual(['selfHit']);
    expect(say(t.events([fired('a1'), boom(2), hurt('a2', 25, 'a1'), end]))).toEqual([
      'friendlyFire',
    ]);
    const near = t.events([fired('a1'), boom(27), end]);
    expect(say(near)).toEqual(['miss']);
    expect(near[0]).toMatchObject({ type: 'fired' });
    expect(say(t.events([fired('a1'), boom(10), end]))).toEqual(['bigMiss']);
    expect(t.stats.get('a1')).toMatchObject({ selfDamage: 25, friendlyDamage: 25, hits: 0 });
    expect(t.stats.get('a1')?.worstSelfOwn).toBe(25);
  });

  it('measures crawling but not being flung', () => {
    const t = make();
    t.snapshot(snap({ a1: 1, a2: 2, b1: 30, b2: 33 }));
    t.snapshot(snap({ a1: 9, a2: 2, b1: 30, b2: 33 }));
    expect(t.stats.get('a1')?.distance).toBe(1);
  });

  it('records crates and sudden death', () => {
    const t = make();
    const m = t.events([
      {
        type: 'crateCollected',
        crateId: 'c',
        defId: 'd',
        snailId: 'a1',
        position: { x: 0, y: 0, z: 0 },
        healed: 25,
        damage: 0,
        weapons: [],
        teamId: 'a',
        text: '+25 HP',
      },
      { type: 'suddenDeathStarted', round: 9, kind: 'water' },
    ]);
    expect(m.map((x) => x.type)).toEqual(['crate', 'heal', 'announce', 'announce']);
    expect(topAnnouncement(m)?.situation).toBe('suddenDeath');
    expect(t.stats.get('a1')).toMatchObject({ crates: 1, healed: 25 });
  });
});
