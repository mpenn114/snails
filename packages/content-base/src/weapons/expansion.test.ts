import { describe, expect, it } from 'vitest';
import {
  createMatch,
  loadContentPacks,
  stateChecksum,
  type MatchSetup,
  type SimEvent,
  type Snail,
  type Vec3,
} from '@snails/core';
import { basePack } from '../index.js';

const { registries } = loadContentPacks([basePack]);

function match(seed = 7, hazards: 'off' | 'on' = 'off'): MatchSetup {
  return createMatch({
    seed,
    teams: [
      { id: 'a', name: 'A', colour: '#f00' },
      { id: 'b', name: 'B', colour: '#00f' },
    ],
    weapons: registries.weapons.list(),
    statuses: registries.statuses.list(),
    areas: registries.areas.list(),
    crates: registries.crates.list(),
    winds: registries.winds.list(),
    turn: { introDuration: 0.1 },
    settings: { demo: true, wind: 'off', crates: 'off', hazards },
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
const enemy = (m: MatchSetup): Snail => m.sim.state.teams[1]!.snails[0] as Snail;

/** Runs a weapon's effects at a point as though it had detonated there. */
function detonate(m: MatchSetup, weapon: string, at: Vec3): SimEvent[] {
  step(m, 30);
  const id = `base:${weapon}`;
  const me = active(m);
  me.aim = { angle: 0, power: 0 };
  const events: SimEvent[] = [];
  const p = m.sim;
  // Drop a projectile of the weapon straight down onto the point.
  p.state.projectiles.push({
    id: 'test',
    position: { x: at.x, y: at.y + 0.6, z: at.z },
    velocity: { x: 0, y: -6, z: 0 },
    ownerSnailId: me.id,
    weaponId: id,
    radius: 0.2,
    age: 1,
    maxAge: weapon === 'conker-splitter' ? 1.2 : 30,
    gravityScale: 1,
    windScale: 0,
  });
  events.push(...step(m, 60));
  return events;
}

/** Endures `n` turns by ending each one. */
function turns(m: MatchSetup, n: number): SimEvent[] {
  const out: SimEvent[] = [];
  for (let i = 0; i < n; i++) {
    const start = m.sim.state.turn.turnNumber;
    for (let k = 0; k < 3000 && m.sim.state.turn.turnNumber === start; k++) {
      if (m.sim.state.turn.phase === 'action') {
        m.sim.enqueue({ type: 'endTurn', teamId: m.sim.state.turn.activeTeamId as string });
      }
      out.push(...m.sim.step());
    }
  }
  return out;
}

/** Puts the enemy snail on the ground near a comfortable open spot of the demo arena. */
function spot(m: MatchSetup): Vec3 {
  return { ...enemy(m).position };
}

describe('expansion weapons', () => {
  it('Lettuce Wall grows terrain without burying snails', () => {
    const m = match();
    const at = spot(m);
    const before = m.sim.terrain.data.filter((v) => v < 0).length;
    const events = detonate(m, 'lettuce-wall', { x: at.x - 2, y: at.y - 0.4, z: at.z });
    expect(events.some((e) => e.type === 'terrainFilled')).toBe(true);
    expect(m.sim.terrain.data.filter((v) => v < 0).length).toBeGreaterThan(before);
    expect(m.sim.terrain.isSolid(enemy(m).position)).toBe(false);
  });

  it('Dew Whirl drags snails towards the impact', () => {
    const m = match();
    const at = spot(m);
    const near = { x: at.x - 4, y: at.y - 0.4, z: at.z };
    const before = Math.abs(enemy(m).position.x - near.x);
    const events = detonate(m, 'dew-whirl', near);
    expect(events.some((e) => e.type === 'snailsPulled')).toBe(true);
    expect(Math.abs(enemy(m).position.x - near.x)).toBeLessThan(before);
  });

  it.each([2.5, 4, 5.5])('Dew Whirl gathers a snail %s m away in the eye, then blasts it', (d) => {
    const m = match();
    const at = spot(m);
    const eye = { x: at.x - d, y: at.y - 0.4, z: at.z };
    step(m, 30);
    let closest = Infinity;
    const events = detonate(m, 'dew-whirl', eye);
    for (let i = 0; i < 60; i++) {
      closest = Math.min(
        closest,
        Math.hypot(enemy(m).position.x - eye.x, enemy(m).position.z - eye.z),
      );
      events.push(...step(m, 1));
    }
    expect(closest).toBeLessThan(1.5);
    expect(events.some((e) => e.type === 'snailDamaged' && e.snailId === enemy(m).id)).toBe(true);
  });

  it('Pepper Sneeze shoves hard without carving', () => {
    const m = match();
    step(m, 30);
    const me = active(m);
    const e = enemy(m);
    e.position = { x: me.position.x + 3, y: me.position.y, z: me.position.z };
    me.facing = 0;
    const solid = m.sim.terrain.data.filter((v) => v < 0).length;
    m.sim.enqueue({ type: 'fire', snailId: me.id, weaponId: 'base:pepper-sneeze' });
    const events = step(m, 5);
    expect(events.some((x) => x.type === 'snailDamaged' && x.snailId === e.id)).toBe(true);
    expect(Math.abs(e.velocity.x)).toBeGreaterThan(5);
    expect(m.sim.terrain.data.filter((v) => v < 0).length).toBe(solid);
  });

  it('Seed Pod Mine arms after 2 s and catches a snail already standing there', () => {
    const m = match();
    const at = spot(m);
    const events = detonate(m, 'seed-pod-mine', { x: at.x + 1, y: at.y - 0.4, z: at.z });
    expect(enemy(m).health).toBe(100);
    events.push(...step(m, 240));
    expect(events.some((e) => e.type === 'objectTriggered')).toBe(true);
    expect(enemy(m).health).toBeLessThan(100);
    expect(m.sim.state.objects?.filter((o) => o.kind === 'mine')).toHaveLength(0);
  });

  it('Boom Radish goes off five seconds after it lands, for 75 on a direct hit', () => {
    const m = match();
    const at = spot(m);
    const events = detonate(m, 'boom-radish', { x: at.x, y: at.y, z: at.z });
    events.push(...step(m, 120));
    expect(enemy(m).health).toBe(100);
    events.push(...step(m, 180));
    expect(events.some((e) => e.type === 'scheduledFired')).toBe(true);
    expect(enemy(m).health).toBeLessThanOrEqual(40);
  });

  it('Conker Splitter bursts into six conkers', () => {
    const m = match();
    const at = spot(m);
    detonate(m, 'conker-splitter', { x: at.x - 3, y: at.y + 2, z: at.z });
    expect(m.sim.state.projectiles.filter((p) => p.weaponId === 'base:conker')).toHaveLength(6);
    const events = step(m, 120);
    expect(events.filter((e) => e.type === 'explosion').length).toBeGreaterThanOrEqual(6);
    expect(m.sim.state.projectiles).toHaveLength(0);
  });

  it('Acid Rain stings and eats the ground over turns', () => {
    const m = match();
    const at = spot(m);
    detonate(m, 'acid-rain', { x: at.x, y: at.y - 0.4, z: at.z });
    const solid = m.sim.terrain.data.filter((v) => v < 0).length;
    const events = turns(m, 2);
    expect(events.some((e) => e.type === 'terrainCarved')).toBe(true);
    expect(m.sim.terrain.data.filter((v) => v < 0).length).toBeLessThan(solid);
    expect(enemy(m).health).toBeLessThan(100);
  });

  it('Egg Timer sticks to a snail, follows it and goes off later', () => {
    const m = match();
    const e = enemy(m);
    detonate(m, 'egg-timer', { ...e.position, y: e.position.y + 0.2 });
    const egg = m.sim.state.scheduled[0];
    expect(egg?.stickSnailId).toBe(e.id);
    e.position = { x: e.position.x + 2, y: e.position.y + 0.2, z: e.position.z };
    e.grounded = false;
    step(m, 60);
    expect(m.sim.state.scheduled[0]?.position.x).toBeCloseTo(e.position.x, 1);
    turns(m, 2);
    expect(m.sim.state.scheduled).toHaveLength(0);
    expect(e.health).toBeLessThan(100);
  });

  it('Frost Lettuce chills its victims', () => {
    const m = match();
    const at = spot(m);
    detonate(m, 'frost-lettuce', { x: at.x + 1, y: at.y - 0.4, z: at.z });
    expect(enemy(m).statuses?.some((s) => s.id === 'base:chill')).toBe(true);
  });

  it('Salt Lamp leaves salt patches a turn later that salt snails', () => {
    const m = match();
    const at = spot(m);
    detonate(m, 'salt-lamp', { x: at.x, y: at.y, z: at.z });
    expect(m.sim.state.scheduled).toHaveLength(4);
    turns(m, 1);
    expect(m.sim.state.areas.filter((a) => a.kind === 'base:salt-patch')).toHaveLength(4);
  });

  it('Swap Slug exchanges places with the nearest snail', () => {
    const m = match();
    step(m, 30);
    const me = active(m);
    const e = enemy(m);
    const mine = { ...me.position };
    const theirs = { ...e.position };
    const events = detonate(m, 'swap-slug', { ...theirs, y: theirs.y + 0.2 });
    expect(events.filter((x) => x.type === 'snailMoved')).toHaveLength(2);
    expect(Math.hypot(me.position.x - theirs.x, me.position.z - theirs.z)).toBeLessThan(1.5);
    expect(Math.hypot(e.position.x - mine.x, e.position.z - mine.z)).toBeLessThan(1.5);
  });

  it('replays identically and forks without touching the original', () => {
    const run = (): string => {
      const m = match(11, 'on');
      const at = spot(m);
      detonate(m, 'lettuce-wall', { x: at.x - 2, y: at.y - 0.4, z: at.z });
      const fork = m.sim.fork();
      const before = stateChecksum(m.sim);
      for (let i = 0; i < 120; i++) fork.step();
      expect(stateChecksum(m.sim)).toBe(before);
      turns(m, 1);
      return stateChecksum(m.sim);
    };
    expect(run()).toBe(run());
  });
});

describe('map hazards', () => {
  it('seeds barrels and mushrooms from the match seed, and none when off', () => {
    const a = match(5, 'on').sim.state.objects ?? [];
    expect(a.length).toBeGreaterThanOrEqual(3);
    expect(match(5, 'on').sim.state.objects).toEqual(a);
    expect(match(5, 'off').sim.state.objects ?? []).toHaveLength(0);
  });

  it('barrels chain when one explodes', () => {
    const m = match(5, 'on');
    step(m, 30);
    const barrels = (): number => m.sim.state.objects!.filter((o) => o.kind === 'barrel').length;
    const [first, second] = m.sim.state.objects!.filter((o) => o.kind === 'barrel');
    second!.position = { ...first!.position, x: first!.position.x + 1.5 };
    const before = barrels();
    first!.fuse = 0.05;
    const events = step(m, 120);
    expect(events.filter((e) => e.type === 'objectRemoved')).toHaveLength(2);
    expect(barrels()).toBe(before - 2);
  });

  it('a falling snail bounces off a mushroom instead of landing', () => {
    const m = match(5, 'on');
    step(m, 30);
    const cap = m.sim.state.objects!.find((o) => o.kind === 'mushroom')!;
    const s = enemy(m);
    s.position = { x: cap.position.x, y: cap.position.y + 4, z: cap.position.z };
    s.velocity = { x: 0, y: 0, z: 0 };
    s.grounded = false;
    s.airborneFromY = s.position.y;
    const events = step(m, 90);
    expect(events.some((e) => e.type === 'mushroomBounced')).toBe(true);
  });
});
