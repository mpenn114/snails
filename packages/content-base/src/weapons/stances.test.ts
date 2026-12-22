import { describe, expect, it } from 'vitest';
import {
  createMatch,
  forkMatch,
  loadContentPacks,
  shellDamageFactor,
  snailPenetration,
  stateChecksum,
  type MatchSetup,
  type SimEvent,
  type Snail,
} from '@snails/core';
import { basePack } from '../index.js';

const { registries } = loadContentPacks([basePack]);

function match(mode: 'elimination' | 'kingOfTheHill' = 'elimination'): MatchSetup {
  return createMatch({
    seed: 7,
    teams: [
      { id: 'a', name: 'A', colour: '#f00' },
      { id: 'b', name: 'B', colour: '#00f' },
    ],
    weapons: registries.weapons.list(),
    statuses: registries.statuses.list(),
    areas: registries.areas.list(),
    winds: registries.winds.list(),
    turn: { introDuration: 0.1 },
    settings: { demo: true, wind: 'off', crates: 'off', hazards: 'off', mode },
  });
}

function step(m: MatchSetup, n: number): SimEvent[] {
  const out: SimEvent[] = [];
  for (let i = 0; i < n; i++) out.push(...m.sim.step());
  return out;
}

const active = (m: MatchSetup): Snail =>
  m.sim.state.teams
    .flatMap((t) => t.snails)
    .find((s) => s.id === m.sim.state.turn.activeSnailId) as Snail;

function ready(m: MatchSetup): Snail {
  step(m, 30);
  expect(m.sim.state.turn.phase).toBe('action');
  return active(m);
}

describe('shell retreat', () => {
  it('ends the turn, protects the snail and delays its next turn', () => {
    const m = match();
    const me = ready(m);
    expect(m.sim.submit({ type: 'shell', snailId: me.id }, me.teamId).ok).toBe(true);
    const events = step(m, 1);
    expect(events.map((e) => e.type)).toContain('snailShelled');
    expect(me.shelled).toBe(true);
    expect(shellDamageFactor(me, false)).toBeCloseTo(0.4);
    expect(shellDamageFactor(me, true)).toBeCloseTo(0.6);
    // Play every other snail's turn until this one acts again.
    for (let i = 0; i < 20 && !(active(m).id === me.id && i > 0); i++) {
      step(m, 120);
      const { turn } = m.sim.state;
      if (turn.phase === 'action' && turn.activeSnailId !== me.id) {
        m.sim.submit({ type: 'endTurn', teamId: turn.activeTeamId as string });
      }
      if (turn.activeSnailId === me.id && turn.turnNumber > 1) break;
    }
    step(m, 400);
    expect(me.shelled).toBeUndefined();
  });

  it('cuts the retreat window short on endTurn', () => {
    const m = match();
    const me = ready(m);
    m.sim.state.turn.phase = 'retreat';
    m.sim.submit({ type: 'endTurn', teamId: me.teamId });
    step(m, 1);
    expect(m.sim.state.turn.phase).not.toBe('retreat');
  });

  it('is deterministic across a fork', () => {
    const m = match();
    const me = ready(m);
    const fork = forkMatch(m);
    for (const x of [m, fork]) {
      x.sim.submit({ type: 'move', snailId: me.id, direction: 0, backflip: true });
      step(x, 200);
      x.sim.submit({ type: 'shell', snailId: me.id });
      step(x, 100);
    }
    expect(stateChecksum(fork.sim)).toBe(stateChecksum(m.sim));
  });
});

describe('backflip', () => {
  it('rises high, goes backwards and needs a moment to recover', () => {
    const m = match();
    const me = ready(m);
    me.facing = 0;
    const from = { ...me.position };
    m.sim.submit({ type: 'move', snailId: me.id, direction: 0, backflip: true });
    let apex = from.y;
    let landed = false;
    for (let i = 0; i < 200 && !landed; i++) {
      landed = step(m, 1).some((e) => e.type === 'snailLanded');
      apex = Math.max(apex, me.position.y);
    }
    expect(landed).toBe(true);
    expect(apex - from.y).toBeGreaterThan(2);
    expect(me.position.x).toBeLessThan(from.x);
    expect(me.recovery).toBeGreaterThan(0);
    const still = { ...me.position };
    m.sim.submit({ type: 'move', snailId: me.id, direction: 1 });
    step(m, 10);
    expect(me.position).toEqual(still);
    step(m, 60);
    expect(me.recovery).toBeUndefined();
  });
});

describe('barrels', () => {
  it('are solid to snails', () => {
    const m = match();
    const me = ready(m);
    const barrel = { ...me.position, x: me.position.x + 0.2 };
    m.sim.state.objects = [
      { id: 'o1', kind: 'barrel', position: barrel, velocityY: 0, ownerSnailId: '', weaponId: '' },
    ];
    step(m, 20);
    expect(snailPenetration(me.position, barrel, 0.5)).toBeLessThan(0.05);
  });
});

describe('King of the Hill hatchlings', () => {
  it('returns a wiped-out team two rounds later with 20 health', () => {
    const m = match('kingOfTheHill');
    const victims = m.sim.state.teams[1]!.snails;
    step(m, 30);
    for (const s of victims) {
      s.alive = false;
      s.health = 0;
    }
    const events: SimEvent[] = [];
    for (let i = 0; i < 12 && !victims[0]!.alive; i++) {
      const { turn } = m.sim.state;
      m.sim.submit({ type: 'endTurn', teamId: turn.activeTeamId as string });
      events.push(...step(m, 800));
    }
    expect(m.sim.state.match.status).toBe('playing');
    expect(events.some((e) => e.type === 'snailRespawned')).toBe(true);
    expect(victims[0]).toMatchObject({ alive: true, hatchling: true, health: 20 });
  });
});
