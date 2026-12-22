import { describe, expect, it } from 'vitest';
import type { ServerMessage, WireEvent } from '@snails/protocol';
import { Social } from './social.js';
import type { TurnFacts } from './social.js';

const ann = { id: 'ann', name: 'Ann', teamIds: ['A'] };
const bob = { id: 'bob', name: 'Bob', teamIds: ['B'] };

function setup() {
  const facts: TurnFacts = {
    activeTeamId: 'A',
    phase: 'action',
    fired: false,
    teams: [
      { id: 'A', snails: [{ id: 'A:0', alive: true }] },
      {
        id: 'B',
        snails: [
          { id: 'B:0', alive: false },
          { id: 'B:1', alive: true },
        ],
      },
    ],
  };
  const sent: ServerMessage[] = [];
  let now = 0;
  const social = new Social(
    () => facts,
    (m) => sent.push(m),
    () => now,
  );
  social.turnStarted();
  const damage = (snailId: string): WireEvent =>
    ({
      type: 'snailDamaged',
      snailId,
      amount: 5,
      remaining: 95,
      sourceSnailId: 'A:0',
      cause: 'explosion',
    }) as WireEvent;
  const play = (events: WireEvent[]): void => {
    facts.fired = true;
    social.observe(events);
    facts.fired = false;
    social.turnStarted();
  };
  const last = (): Extract<ServerMessage, { type: 'predictionResult' }> =>
    sent.at(-1) as Extract<ServerMessage, { type: 'predictionResult' }>;
  return { facts, sent, social, play, damage, last, tick: (ms: number) => (now += ms) };
}

describe('emotes', () => {
  it('pops over the first living snail and cools down for 3 s', () => {
    const s = setup();
    expect(s.social.emote(bob, 'laugh')).toBe(true);
    expect(s.sent.at(-1)).toMatchObject({ type: 'emoteShown', snailId: 'B:1' });
    s.tick(2999);
    expect(s.social.emote(bob, 'cry')).toBe(false);
    s.tick(1);
    expect(s.social.emote(bob, 'cry')).toBe(true);
  });
});

describe('predictions', () => {
  it('takes one call per turn, not your own and not after the shot', () => {
    const s = setup();
    expect(s.social.predict(ann, 'hit')).toBe(false);
    expect(s.social.predict(bob, 'hit')).toBe(true);
    expect(s.social.predict(bob, 'kill')).toBe(false);
    s.facts.fired = true;
    expect(s.social.predict({ ...bob, id: 'cat' }, 'hit')).toBe(false);
  });

  it('scores a right call with a streak bonus and resets on a wrong one', () => {
    const s = setup();
    s.social.predict(bob, 'hit');
    s.play([s.damage('B:1')]);
    expect(s.last()).toMatchObject({ outcome: 'hit', standings: [{ points: 2, streak: 1 }] });
    s.social.predict(bob, 'miss');
    s.play([s.damage('A:0')]);
    expect(s.last()).toMatchObject({ outcome: 'miss', standings: [{ points: 4, streak: 2 }] });
    s.social.predict(bob, 'kill');
    s.play([]);
    expect(s.last().standings[0]).toMatchObject({ points: 4, streak: 0 });
  });

  it('voids a turn with no shot and keeps the streak', () => {
    const s = setup();
    s.social.predict(bob, 'miss');
    s.social.turnStarted();
    expect(s.last()).toMatchObject({ outcome: 'void', standings: [{ points: 0 }] });
  });
});
