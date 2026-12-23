import {
  DEFAULT_MOVEMENT_CONFIG,
  facingToward,
  findGround,
  FIXED_DT,
  forkMatch,
  livingSnails,
  weaponAvailability,
  type MatchSetup,
  type Snail,
  type Vec3,
} from '@snails/core';
import type { ThinkMeter } from './budget.js';
import type { PlannedCommand } from './types.js';

/** Farthest (m, on the ground plane) an enemy may be for the CPU to walk over and shove it. */
const SHOVE_RANGE = 9;
/** Where the CPU wants to stand before shoving (m from the victim). */
const STAND_OFF = 1.6;
/** A drop this deep (m) next to a snail makes it worth shoving. */
const LEDGE = 2;
/** Work charged to the think meter for each approach tried. */
const APPROACH_WORK = 25;
/** Longest approach crawl in ticks (the move budget is 8 s). */
const MAX_CRAWL_TICKS = 420;
const SETTLE_TICKS = 45;

/** True when there is water or a long drop within a shove of `p`. */
export function nearDrop(match: MatchSetup, p: Vec3): boolean {
  const { state, terrain } = match.sim;
  const top = terrain.worldSize().y;
  for (let k = 0; k < 8; k++) {
    for (const r of [1.5, 3]) {
      const x = p.x + Math.cos((k * Math.PI) / 4) * r;
      const z = p.z + Math.sin((k * Math.PI) / 4) * r;
      const hit = findGround(terrain, { x, y: p.y + 1, z }, top);
      if (!hit || hit.point.y < state.terrain.waterLevel || p.y - hit.point.y > LEDGE) return true;
    }
  }
  return false;
}

/** Turn towards `to`, crawl `ticks` (optionally hopping at the start) and stop. */
function approach(snail: Snail, to: Vec3, ticks: number, jump: boolean): PlannedCommand[] {
  const id = snail.id;
  const delta = facingToward(snail.position, to) - snail.facing;
  const turn = Math.atan2(Math.sin(delta), Math.cos(delta));
  const turnTicks = Math.round(Math.abs(turn) / (DEFAULT_MOVEMENT_CONFIG.turnRate * FIXED_DT));
  const out: PlannedCommand[] = [];
  if (turnTicks > 0) {
    const spin = { type: 'move' as const, snailId: id, direction: 0 as const };
    out.push({ atTick: 0, command: { ...spin, turn: Math.sign(turn) } });
  }
  out.push({
    atTick: turnTicks,
    command: { type: 'move', snailId: id, direction: 1, turn: 0, jump },
  });
  out.push({ atTick: turnTicks + ticks, command: { type: 'move', snailId: id, direction: 0 } });
  return out;
}

/** An approach that was played out: the commands, the world afterwards and how long it took. */
export interface Approach {
  moves: PlannedCommand[];
  fork: MatchSetup;
  ticks: number;
}

function playOut(match: MatchSetup, moves: PlannedCommand[]): Approach {
  const ticks = (moves[moves.length - 1]?.atTick ?? 0) + SETTLE_TICKS;
  const fork = forkMatch(match);
  let next = 0;
  for (let t = 0; t < ticks; t++) {
    while (next < moves.length && moves[next]!.atTick <= t) {
      fork.sim.enqueue(moves[next++]!.command);
    }
    fork.sim.step();
  }
  return { moves, fork, ticks };
}

function hasShover(match: MatchSetup, teamId: string): boolean {
  const team = match.sim.state.teams.find((t) => t.id === teamId);
  if (!team) return false;
  return match.weapons.list().some((w) => w.melee && weaponAvailability(team, w) === 'ok');
}

/**
 * Walks up to the nearest enemy that stands by water or a ledge. Returns the approaches that end
 * alive and unhurt next to it, for the caller to score with its melee weapons. Empty when there
 * is no melee weapon, no such enemy in range or no think budget left.
 */
export function shoveApproaches(match: MatchSetup, teamId: string, meter: ThinkMeter): Approach[] {
  const { state } = match.sim;
  const me = livingSnails(state).find((s) => s.id === state.turn.activeSnailId);
  if (!me || !hasShover(match, teamId)) return [];
  const flat = (p: Vec3): number => Math.hypot(p.x - me.position.x, p.z - me.position.z);
  const victim = livingSnails(state)
    .filter((s) => s.teamId !== teamId && flat(s.position) <= SHOVE_RANGE)
    .sort((a, b) => flat(a.position) - flat(b.position))
    .find((s) => nearDrop(match, s.position));
  if (!victim) return [];
  const speed = DEFAULT_MOVEMENT_CONFIG.crawlSpeed * FIXED_DT;
  const walk = Math.max(0, Math.round((flat(victim.position) - STAND_OFF) / speed));
  const out: Approach[] = [];
  for (const [ticks, jump] of [
    [walk, false],
    [Math.round(walk * 0.7), true],
  ] as const) {
    if (meter.expired() || meter.remaining() < APPROACH_WORK) break;
    meter.spend(APPROACH_WORK);
    const moves = approach(me, victim.position, Math.min(MAX_CRAWL_TICKS, ticks), jump);
    const a = playOut(match, moves);
    const after = livingSnails(a.fork.sim.state).find((s) => s.id === me.id);
    if (after && after.health >= me.health && a.fork.sim.state.turn.activeSnailId === me.id) {
      out.push(a);
    }
  }
  return out;
}
