import {
  facingToward,
  facingVector,
  distance,
  livingSnails,
  stockOf,
  weaponAvailability,
  type MatchSetup,
  type Snail,
  type Vec3,
  type WeaponDefinition,
} from '@snails/core';
import { predictImpact, solveAim, type SolverAim } from '../solver/index.js';
import {
  SELF_RISK,
  damageSpecs,
  rankTargets,
  scoreImpact,
  type ScoreWeights,
} from '../targeting/index.js';
import { scoreStrike } from './strike.js';
import type { ThinkMeter } from './budget.js';
import type { PersonalityProfile } from './personalities.js';

/** A concrete shot the CPU could take now, with its evaluation. */
export interface ShotCandidate {
  weaponId: string;
  targetId: string;
  aim: SolverAim;
  /** True for a melee strike (no projectile; aim angle is 0). */
  melee: boolean;
  /** Dropped at the snail's feet with a long fuse: the CPU must get away afterwards. */
  plant?: boolean;
  /** Raw impact score (damage, kills, risks) before the stock-cost adjustment. */
  score: number;
  /** Score adjusted by the weapon's stock cost; candidates are ranked by this. */
  value: number;
  selfDamage: number;
  kills: number;
}

/** Options for {@link planWeaponShots}. */
export interface WeaponPlanOptions {
  /** Total solver samples across all weapons and targets. */
  samples: number;
  weights: ScoreWeights;
  profile: PersonalityProfile;
  /** Meter charged with the work spent; its deadline stops the search early. */
  meter?: ThinkMeter;
}

/** Shots scoring below this are "no good attack": the CPU prefers to move first. */
export const ATTACK_THRESHOLD = 15;

const MAX_WEAPONS = 4;
/** Melee weapons this shoving are judged by playing them out (falls and puddles count). */
const SHOVE_KNOCKBACK = 12;
/** Generic preference used only to order weapons when the sample budget is too small for all. */
const CATEGORY_ORDER: Readonly<Record<string, number>> = {
  projectile: 5,
  thrown: 4,
  bouncing: 4,
  guided: 4,
  area: 3,
  special: 2,
};

/** The endless basics are marked down, so stocked weapons get used while they last. */
const PLAIN_COST = 1.4;

/** Divisor for a weapon with `stock` left: the rarer, the slightly dearer; endless ones most. */
export function stockCost(stock: number): number {
  return Number.isFinite(stock) ? 1 + 0.1 / Math.max(1, stock) : PLAIN_COST;
}

/** Score divided by cost for positive scores, multiplied for negative ones (costly = worse). */
function adjusted(score: number, kills: number, cost: number): number {
  const c = kills > 0 ? 1 : cost;
  return score >= 0 ? score / c : score * c;
}

/** Fused this long, a charge is something to put down and run from, not to shoot. */
const PLANT_FUSE = 3;
/** Enemies this close (m) to a planted charge count as huddled round it. */
const HUDDLE_REACH = 3;

function isPlanted(w: WeaponDefinition): boolean {
  return w.effects.some((e) => e.type === 'schedule' && (e.seconds ?? 0) >= PLANT_FUSE);
}

/** Planting candidates: drop the charge when an enemy stands well inside its blast. */
export function plantCandidates(
  match: MatchSetup,
  shooter: Snail,
  opts: WeaponPlanOptions,
): ShotCandidate[] {
  const { state } = match.sim;
  const team = state.teams.find((t) => t.id === shooter.teamId);
  if (!team) return [];
  const out: ShotCandidate[] = [];
  for (const w of match.weapons.list()) {
    if (!isPlanted(w) || weaponAvailability(team, w) !== 'ok') continue;
    const s = scoreImpact(state, shooter.teamId, w, shooter.position, opts.weights);
    // The retreat gets us clear, so only friends and enemies count.
    const score = s.score + s.selfDamage * SELF_RISK * opts.weights.caution;
    // One per match: save it for a kill or a huddle.
    const huddle = livingSnails(state).filter(
      (e) => e.teamId !== shooter.teamId && distance(e.position, shooter.position) <= HUDDLE_REACH,
    ).length;
    if (score <= 0 || (s.kills === 0 && huddle < 2)) continue;
    const near = rankTargets(state, shooter.teamId, opts.weights)[0];
    const enemy = livingSnails(state).find((e) => e.id === near?.snailId);
    out.push({
      weaponId: w.id,
      targetId: near?.snailId ?? '',
      aim: {
        angle: 0,
        power: 0,
        facing: enemy ? facingToward(shooter.position, enemy.position) : 0,
      },
      melee: true,
      plant: true,
      score,
      value: adjusted(score, s.kills, stockCost(stockOf(team, w))),
      selfDamage: 0,
      kills: s.kills,
    });
  }
  return out;
}

/** Weapons `teamId` can fire now (researched, in stock) that the solver can model, best category first. */
export function usableRanged(match: MatchSetup, teamId: string): WeaponDefinition[] {
  const team = match.sim.state.teams.find((t) => t.id === teamId);
  if (!team) return [];
  return match.weapons
    .list()
    .filter(
      (w) =>
        !w.melee &&
        !isPlanted(w) &&
        w.endsAction !== false &&
        w.category in CATEGORY_ORDER &&
        damageSpecs(w).length > 0 &&
        weaponAvailability(team, w) === 'ok',
    )
    .sort((a, b) => (CATEGORY_ORDER[b.category] ?? 0) - (CATEGORY_ORDER[a.category] ?? 0));
}

/** Rejects shots whose self damage exceeds the personality's tolerance unless they kill. */
function riskAllowed(
  selfDamage: number,
  kills: number,
  shooter: Snail,
  p: PersonalityProfile,
): boolean {
  return kills > 0 || selfDamage <= p.selfRiskTolerance * shooter.health;
}

function evaluateAim(
  match: MatchSetup,
  shooter: Snail,
  weapon: WeaponDefinition,
  targetId: string,
  aim: SolverAim,
  opts: WeaponPlanOptions,
): ShotCandidate | null {
  const { state, terrain } = match.sim;
  const hit = predictImpact(state, terrain, shooter, weapon, aim);
  const s = scoreImpact(state, shooter.teamId, weapon, hit.position, opts.weights);
  if (!riskAllowed(s.selfDamage, s.kills, shooter, opts.profile)) return null;
  const team = state.teams.find((t) => t.id === shooter.teamId);
  const cost = stockCost(team ? stockOf(team, weapon) : Infinity);
  return {
    weaponId: weapon.id,
    targetId,
    aim,
    melee: false,
    score: s.score,
    value: adjusted(s.score, s.kills, cost),
    selfDamage: s.selfDamage,
    kills: s.kills,
  };
}

/** Melee candidates: strikes at enemies within reach plus most of the blast radius. */
export function meleeCandidates(
  match: MatchSetup,
  shooter: Snail,
  opts: WeaponPlanOptions,
): ShotCandidate[] {
  const { state } = match.sim;
  const team = state.teams.find((t) => t.id === shooter.teamId);
  if (!team) return [];
  const out: ShotCandidate[] = [];
  const enemies = livingSnails(state).filter((s) => s.teamId !== shooter.teamId);
  for (const w of match.weapons.list()) {
    if (!w.melee || w.endsAction === false || weaponAvailability(team, w) !== 'ok') continue;
    const radius = Math.max(0, ...damageSpecs(w).map((d) => d.radius));
    for (const e of enemies) {
      const d = Math.hypot(e.position.x - shooter.position.x, e.position.z - shooter.position.z);
      if (d > w.melee.reach + radius * 0.6 || Math.abs(e.position.y - shooter.position.y) > 1.5) {
        continue;
      }
      const facing = facingToward(shooter.position, e.position);
      const f = facingVector({ ...shooter, facing });
      const at: Vec3 = {
        x: shooter.position.x + f.x * w.melee.reach,
        y: shooter.position.y,
        z: shooter.position.z + f.z * w.melee.reach,
      };
      const shove = damageSpecs(w).some((d) => d.knockback >= SHOVE_KNOCKBACK);
      const raw = shove
        ? scoreStrike(match, shooter, w, facing, opts.weights)
        : scoreImpact(state, shooter.teamId, w, at, opts.weights);
      // Melee never hurts the attacker, so undo the self-damage penalty scoreImpact applied.
      const s = {
        ...raw,
        score: raw.score + (shove ? 0 : raw.selfDamage * SELF_RISK * opts.weights.caution),
        selfDamage: 0,
      };
      if (s.score <= 0) continue;
      const cost = stockCost(stockOf(team, w));
      out.push({
        weaponId: w.id,
        targetId: e.id,
        aim: { angle: 0, power: 1, facing },
        melee: true,
        score: s.score,
        value: adjusted(s.score, s.kills, cost),
        selfDamage: s.selfDamage,
        kills: s.kills,
      });
    }
  }
  return out;
}

/** Solver budget plan: how many weapons and targets to evaluate for `samples` total. */
export function budgetShape(samples: number): { weapons: number; targets: number } {
  return {
    weapons: Math.min(MAX_WEAPONS, Math.max(1, Math.floor(samples / 100))),
    targets: samples >= 1000 ? 3 : samples >= 100 ? 2 : 1,
  };
}

/**
 * The weapons to evaluate this turn: the most preferred one plus a window that rotates through
 * all the others, so the whole arsenal gets used without spending samples on everything.
 */
export function chooseArsenal(
  usable: readonly WeaponDefinition[],
  n: number,
  turnNumber: number,
): WeaponDefinition[] {
  if (usable.length <= n) return [...usable];
  const [first, ...rest] = usable as [WeaponDefinition, ...WeaponDefinition[]];
  const start = turnNumber * Math.max(1, n - 1);
  return [first, ...Array.from({ length: n - 1 }, (_, i) => rest[(start + i) % rest.length]!)];
}

/**
 * Evaluates every usable weapon against the best targets from the active snail's current spot and
 * returns the acceptable shots, best first. Ranged weapons (in stock, not locked, solver-modelled)
 * share the `samples` budget; each target shot is solved with `solveAim` and scored with
 * `scoreImpact`. Shots whose predicted self damage exceeds `selfRiskTolerance x health` are
 * dropped unless they kill. Value is score over a stock cost (rare stock costs more; kills ignore
 * cost). Melee weapons are considered only for enemies within their reach and need no samples.
 * Deterministic; does not mutate `match`.
 * @param match - Running match in the action phase.
 * @param teamId - Planning team (its active snail shoots).
 * @param opts - Sample budget and personality weights.
 */
export function planWeaponShots(
  match: MatchSetup,
  teamId: string,
  opts: WeaponPlanOptions,
): ShotCandidate[] {
  const { state, terrain } = match.sim;
  const shooter = livingSnails(state).find((s) => s.id === state.turn.activeSnailId);
  if (!shooter || shooter.teamId !== teamId) return [];
  const out = [...meleeCandidates(match, shooter, opts), ...plantCandidates(match, shooter, opts)];
  const shape = budgetShape(opts.samples);
  const weapons = chooseArsenal(usableRanged(match, teamId), shape.weapons, state.turn.turnNumber);
  const targets = rankTargets(state, teamId, opts.weights).slice(0, shape.targets);
  const per = Math.max(10, Math.floor(opts.samples / Math.max(1, weapons.length * targets.length)));
  for (const w of weapons) {
    for (const t of targets) {
      const target = livingSnails(state).find((s) => s.id === t.snailId);
      if (!target) continue;
      if (opts.meter?.expired()) return sortShots(out);
      const solved = solveAim(state, terrain, shooter, w, target.position, {
        samples: per,
        shouldStop: opts.meter ? () => opts.meter!.expired() : undefined,
      });
      opts.meter?.spend(solved.used + 1);
      const aim = { angle: solved.angle, power: solved.power, facing: solved.facing };
      const c = evaluateAim(match, shooter, w, t.snailId, aim, opts);
      if (c) out.push(c);
    }
  }
  return sortShots(out);
}

function sortShots(out: ShotCandidate[]): ShotCandidate[] {
  return out.sort((a, b) => b.value - a.value || (a.weaponId < b.weaponId ? -1 : 1));
}
