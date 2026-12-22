import { forkMatch, type MatchSetup, type Snail, type WeaponDefinition } from '@snails/core';
import type { ImpactScore, ScoreWeights } from '../targeting/index.js';

/** Ticks simulated after a strike, long enough for a flung snail to land or sink. */
const STRIKE_TICKS = 240;

/**
 * Plays a melee strike on a fork and scores what actually happened, so falls and drownings count
 * and not just the sting. Never mutates `match`.
 */
export function scoreStrike(
  match: MatchSetup,
  shooter: Snail,
  weapon: WeaponDefinition,
  facing: number,
  weights: ScoreWeights,
): ImpactScore {
  const fork = forkMatch(match);
  fork.sim.enqueue({ type: 'aim', snailId: shooter.id, angle: 0, power: 1, facing });
  fork.sim.enqueue({ type: 'fire', snailId: shooter.id, weaponId: weapon.id });
  for (let i = 0; i < STRIKE_TICKS; i++) fork.sim.step();
  const after = new Map(fork.sim.state.teams.flatMap((t) => t.snails).map((s) => [s.id, s]));
  const out: ImpactScore = { score: 0, enemyDamage: 0, allyDamage: 0, selfDamage: 0, kills: 0 };
  for (const s of match.sim.state.teams.flatMap((t) => t.snails)) {
    const now = after.get(s.id);
    if (!s.alive || !now || s.id === shooter.id) continue;
    const lost = s.health - (now.alive ? now.health : 0);
    if (s.teamId === shooter.teamId) {
      out.allyDamage += lost;
      out.score -= lost * weights.caution;
      continue;
    }
    out.enemyDamage += lost;
    out.score += lost * weights.aggression;
    if (!now.alive) {
      out.kills += 1;
      out.score += weights.killBonus;
    }
  }
  return out;
}
