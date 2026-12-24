import { livingSnails, type MatchSetup, type Snail, type Vec3 } from '@snails/core';
import { planMovement, type MovementPlan } from '../movement/plan.js';
import type { ShotCandidate } from './weapon-plan.js';

/** Longest march (ticks) towards the zone; far longer than an ordinary reposition. */
const MARCH_TICKS = 480;
/** Movement scripts even the weakest CPU tries when heading for the zone. */
const MARCH_CANDIDATES = 24;
/** A march must gain at least this many metres to be worth it. */
const PROGRESS = 1;
/** How much more a shot is worth when its target stands in the zone. */
const CLEARING_BONUS = 20;

/** Metres across the ground from `p` to the zone's centre; Infinity without a zone. */
function hillDistance(match: MatchSetup, p: Vec3): number {
  const hill = match.sim.state.hill;
  return hill ? Math.hypot(p.x - hill.position.x, p.z - hill.position.z) : Infinity;
}

/** True when `p` counts for the zone (King of the Hill only). */
export function inHill(match: MatchSetup, p: Vec3): boolean {
  const hill = match.sim.state.hill;
  return hill !== undefined && hillDistance(match, p) <= hill.radius;
}

/**
 * The way to the zone for `snail`: a march that ends inside it or clearly nearer to it, or null
 * when there is no zone, the snail already holds it, or no walk gets closer.
 */
export function marchToHill(
  match: MatchSetup,
  teamId: string,
  snail: Snail,
  candidates: number,
): MovementPlan | null {
  if (!match.sim.state.hill || inHill(match, snail.position)) return null;
  const plan = planMovement(match, teamId, {
    candidates: Math.max(MARCH_CANDIDATES, candidates),
    maxTicks: MARCH_TICKS,
    scorePosition: (_s, p) => (inHill(match, p) ? 100 : 0) - hillDistance(match, p),
  });
  const gain = hillDistance(match, snail.position) - hillDistance(match, plan.end);
  return plan.commands.length > 0 && (gain >= PROGRESS || inHill(match, plan.end)) ? plan : null;
}

/** Puts shots at snails holding the zone first. */
export function preferClearing(match: MatchSetup, shots: ShotCandidate[]): ShotCandidate[] {
  if (!match.sim.state.hill) return shots;
  const held = new Set(
    livingSnails(match.sim.state)
      .filter((s) => inHill(match, s.position))
      .map((s) => s.id),
  );
  return shots
    .map((s) =>
      s.value > 0 && held.has(s.targetId) ? { ...s, score: s.score + CLEARING_BONUS } : s,
    )
    .sort((a, b) => b.score - a.score);
}
