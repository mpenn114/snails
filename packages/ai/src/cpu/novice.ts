import { distance, forkMatch, livingSnails, type MatchSetup, type Rng } from '@snails/core';
import type { SolverAim } from '../solver/index.js';
import type { AimMemory } from './accuracy.js';
import type { ShotCandidate } from './weapon-plan.js';

/** How often a lesser CPU really hits, checked by playing the shot out before it is fired. */
export interface NoviceAim {
  /** Chance of a shot that hurts an enemy. */
  hit: number;
  /** Factor on that chance for the first shot at a new target. */
  fresh: number;
  /** Rounds in which no enemy may be hit twice running, nor knocked off a ledge. */
  gentleRounds: number;
  /** Rounds in which no shot may knock an enemy off a ledge or kill it. */
  noLedgeRounds: number;
}

/** What a shot would really do. */
export interface ShotOutcome {
  hurtsEnemy: boolean;
  hurtsSelf: boolean;
  /** An enemy dies or ends far below where it stood. */
  drops: boolean;
}

/** Longest a tried shot is followed (ticks). */
const FOLLOW_TICKS = 600;
/** A fall longer than this (m) counts as knocked off a ledge. */
const LEDGE_DROP = 1.5;
/** How far (m) a first miss lands from the target; later ones close in, but stay visible. */
const FIRST_MISS = 8;
const LEAST_MISS = 4.5;

/** Fires `aim` in a copy of the match and reports who it hurt. */
export function tryShot(
  match: MatchSetup,
  snailId: string,
  weaponId: string,
  aim: SolverAim,
): ShotOutcome {
  const fork = forkMatch(match);
  const { state } = fork.sim;
  const me = livingSnails(state).find((s) => s.id === snailId);
  const enemies = livingSnails(state).filter((s) => s.teamId !== me?.teamId);
  const heights = new Map(enemies.map((s) => [s.id, s.position.y]));
  const turn = state.turn.turnNumber;
  const out: ShotOutcome = { hurtsEnemy: false, hurtsSelf: false, drops: false };
  fork.sim.enqueue({ type: 'aim', snailId, ...aim });
  fork.sim.enqueue({ type: 'fire', snailId, weaponId });
  for (let t = 0; t < FOLLOW_TICKS && state.turn.turnNumber === turn; t++) {
    for (const e of fork.sim.step()) {
      if (e.type !== 'snailDamaged' && e.type !== 'snailDrowned') continue;
      if (heights.has(e.snailId)) out.hurtsEnemy = true;
      else if (e.snailId === snailId) out.hurtsSelf = true;
    }
    if (state.turn.phase === 'retreat' && me) {
      fork.sim.enqueue({ type: 'endTurn', teamId: me.teamId });
    }
  }
  out.drops = enemies.some((s) => !s.alive || heights.get(s.id)! - s.position.y > LEDGE_DROP);
  return out;
}

/** Aims that are visibly wrong by about `miss` metres, the most natural mistakes first. */
function misses(aim: SolverAim, range: number, miss: number, side: 1 | -1): SolverAim[] {
  const long = Math.min(1, aim.power * (1 + miss / (2 * range)));
  const short = Math.max(0.05, aim.power * (1 - Math.min(0.8, miss / (2 * range))));
  const yaw = Math.atan2(miss, range) * side;
  return [
    { ...aim, power: side === 1 ? long : short },
    { ...aim, power: side === 1 ? short : long },
    { ...aim, facing: aim.facing + yaw },
    { ...aim, facing: aim.facing - yaw },
    { ...aim, facing: aim.facing + (side * Math.PI) / 2 },
    { ...aim, facing: aim.facing - (side * Math.PI) / 2, power: short },
    { ...aim, facing: aim.facing + Math.PI, power: Math.min(aim.power, 0.3) },
  ];
}

/** One shot to decide on. */
export interface NoviceShot {
  match: MatchSetup;
  snailId: string;
  pick: ShotCandidate;
  /** The aim as the hand would hold it, wobble included. */
  aim: SolverAim;
}

/**
 * The aim a novice actually fires: a shot that connects with probability `skill.hit` (less at a
 * new target), otherwise a believable miss that hurts no enemy. Early on it also never lands two
 * hits running on one snail or knocks one off a ledge. Updates `memory`; consumes two draws.
 */
export function noviceAim(
  shot: NoviceShot,
  skill: NoviceAim,
  memory: AimMemory,
  rng: Rng,
): SolverAim {
  const { match, snailId, pick, aim } = shot;
  const roll = rng.next();
  const coin = rng.next() < 0.5 ? 1 : -1;
  const { state } = match.sim;
  const snails = livingSnails(state);
  const me = snails.find((s) => s.id === snailId);
  const target = snails.find((s) => s.id === pick.targetId);
  if (!me || !target) return aim;
  const seen = memory.get(target.id) ?? { tries: 0, side: coin };
  const round = Math.ceil(state.turn.turnNumber / state.teams.length);
  const spared = round <= skill.gentleRounds && seen.hit === true;
  const chance = skill.hit * (seen.tries === 0 ? skill.fresh : 1);
  const allowed = (o: ShotOutcome): boolean => !(o.drops && round <= skill.noLedgeRounds);
  const remember = (hit: boolean): void => {
    memory.set(target.id, { tries: seen.tries + 1, side: seen.side === 1 ? -1 : 1, hit });
  };
  const exact = pick.aim;
  if (!spared && roll < chance) {
    for (const candidate of [aim, exact]) {
      const o = tryShot(match, snailId, pick.weaponId, candidate);
      if (o.hurtsEnemy && allowed(o)) {
        remember(true);
        return candidate;
      }
    }
  }
  const range = Math.max(3, distance(me.position, target.position));
  const miss = Math.max(LEAST_MISS, FIRST_MISS * 0.8 ** seen.tries);
  for (const candidate of misses(exact, range, miss, seen.side)) {
    const o = tryShot(match, snailId, pick.weaponId, candidate);
    if (!o.hurtsEnemy && !o.hurtsSelf) {
      remember(false);
      return candidate;
    }
  }
  remember(false);
  return aim;
}
