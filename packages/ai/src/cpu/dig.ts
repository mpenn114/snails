import {
  facingToward,
  livingSnails,
  weaponAvailability,
  type MatchSetup,
  type Snail,
} from '@snails/core';
import type { ShotCandidate } from './weapon-plan.js';

const DRILL = 'base:shell-drill';

/**
 * With nothing to hit, tunnel towards the nearest enemy: in caves that opens the line of fire
 * for later turns. Null without a drill or an enemy.
 */
export function digTowards(match: MatchSetup, shooter: Snail): ShotCandidate | null {
  const team = match.sim.state.teams.find((t) => t.id === shooter.teamId);
  const drill = match.weapons.list().find((w) => w.id === DRILL);
  if (!team || !drill || weaponAvailability(team, drill) !== 'ok') return null;
  const flat = (s: Snail): number =>
    Math.hypot(s.position.x - shooter.position.x, s.position.z - shooter.position.z);
  const enemy = livingSnails(match.sim.state)
    .filter((s) => s.teamId !== shooter.teamId)
    .sort((a, b) => flat(a) - flat(b))[0];
  if (!enemy) return null;
  const angle = Math.atan2(enemy.position.y - shooter.position.y, flat(enemy));
  const facing = facingToward(shooter.position, enemy.position);
  return {
    weaponId: DRILL,
    targetId: enemy.id,
    aim: { angle, power: 1, facing },
    melee: true,
    score: 0,
    value: 0,
    selfDamage: 0,
    kills: 0,
  };
}
