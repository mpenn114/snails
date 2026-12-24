import {
  distance,
  forkMatch,
  livingSnails,
  type MatchSetup,
  Rng,
  type Snail,
  type Vec3,
} from '@snails/core';
import { planMovement } from '../movement/index.js';
import type { ScoreWeights } from '../targeting/index.js';
import { ThinkMeter } from './budget.js';
import { digTowards } from './dig.js';
import { predictImpact } from '../solver/predict.js';
import type { SolverAim } from '../solver/index.js';
import { inHill, marchToHill, preferClearing } from './hill.js';
import { humanAim } from './accuracy.js';
import { noviceAim } from './novice.js';
import { CASUAL_PROFILE, DIFFICULTY_PROFILES, type DifficultyProfile } from './difficulty.js';
import { planPostShotRetreat } from './retreat.js';
import { shoveApproaches } from './shove.js';
import { rerankByReply } from './lookahead.js';
import { PERSONALITY_PROFILES, type PersonalityProfile } from './personalities.js';
import type { CpuConfig, CpuOptions, PlannedCommand, TurnPlan } from './types.js';
import {
  ATTACK_THRESHOLD,
  meleeCandidates,
  planWeaponShots,
  type ShotCandidate,
} from './weapon-plan.js';

/** Crawl allowed to get away from a planted charge. */
const PLANT_RETREAT_TICKS = 260;
/** Longer crawl of a CPU that minds where it ends its turn. */
const WARY_RETREAT_TICKS = 100;
/** Ticks between the aim command and the fire command (the aim "settles"). */
const AIM_TO_FIRE_TICKS = 30;
/** Pause between a hesitant CPU's aim changes, and how far off each one starts. */
const DITHER_TICKS = 25;
const DITHER_ANGLE = (7 * Math.PI) / 180;
const DITHER_POWER = 0.06;
/** Longest crawl (ticks) of a movement script. */
const MOVE_TICKS = 90;
/** Ticks simulated after a movement script so the snail finishes sliding or falling. */
const SETTLE_TICKS = 45;
/** Number of top shots the two-turn lookahead judges. */
const LOOKAHEAD_COUNT = 2;
/** Difficulties that try fewer movement scripts than this do not stalk a shove. */
const MIN_SHOVE_CANDIDATES = 12;
/** A shove must beat the best shot from here by this much to be worth the walk. */
const SHOVE_MARGIN = 8;
/** Preferred distance (m) to the nearest enemy when repositioning. */
const IDEAL_RANGE = 14;
/** Range aimed for when there is nothing to shoot at from here. */
const CLOSE_RANGE = 6;
/** Metres within which a crate pulls a greedy CPU's movement score. */
const CRATE_REACH = 12;

/** Standard normal sample (Box-Muller) from `rng`; always consumes two draws. */
function gauss(rng: Rng): number {
  const u = Math.max(1e-9, rng.next());
  const v = rng.next();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/** Health fraction at or below which a CPU may finish its turn inside its shell. */
const SHELL_HEALTH = 0.3;

/** The turn's last command: shell up sometimes when badly hurt (by temperament), else simply end. */
function closingCommand(
  teamId: string,
  snail: Snail,
  profile: PersonalityProfile,
  rng: Rng,
): PlannedCommand['command'] {
  const roll = rng.next();
  const hurt = snail.health <= snail.maxHealth * SHELL_HEALTH;
  return hurt && roll < 0.35 * profile.caution
    ? { type: 'shell', snailId: snail.id }
    : { type: 'endTurn', teamId };
}

/** Retreat crawl followed by the closing command, so no CPU waits out the retreat window. */
function retreatScript(
  moves: PlannedCommand[],
  close: PlannedCommand['command'],
): PlannedCommand[] {
  const last = moves[moves.length - 1];
  return [...moves, { atTick: last ? last.atTick + SETTLE_TICKS : 0, command: close }];
}

function endTurnPlan(
  from: PlannedCommand[],
  tick: number,
  close: PlannedCommand['command'],
): TurnPlan {
  return { commands: [...from, { atTick: tick, command: close }] };
}

/** Personality weights; revenge targets the team that last hit one of `teamId`'s snails. */
function planWeights(p: PersonalityProfile, match: MatchSetup, teamId: string): ScoreWeights {
  const w: ScoreWeights = { aggression: p.aggression, caution: p.caution, killBonus: p.killBonus };
  const mine = match.sim.state.teams.find((t) => t.id === teamId);
  const grudge = mine?.snails.find((s) => s.alive && s.lastHitByTeam !== undefined);
  if (grudge?.lastHitByTeam && grudge.lastHitByTeam !== teamId) {
    w.revenge = { teamId: grudge.lastHitByTeam, factor: p.revenge };
  }
  return w;
}

/** Per-turn RNG: same seed and same match moment give the same draws. */
function turnRng(match: MatchSetup, seed: number): Rng {
  const { tick, turn } = match.sim.state;
  return new Rng(
    (seed ^ Math.imul(tick + 1, 0x9e3779b1) ^ Math.imul(turn.turnNumber + 1, 0x85ebca6b)) >>> 0,
  );
}

/** A match copy in which the wind is zero (a CPU that "ignores the wind"). */
function withoutWind(match: MatchSetup): MatchSetup {
  const fork = forkMatch(match);
  fork.sim.state.wind = { strength: 0, direction: 0 };
  return fork;
}

/** Prefers high ground at a comfortable range from enemies, and (greed) spots near crates. */
function positionScorer(match: MatchSetup, greed: number, range: number) {
  const crates = match.sim.state.crates.filter((c) => c.grounded).map((c) => c.position);
  return (_s: Snail, p: Vec3, enemies: readonly Snail[]): number => {
    const near = enemies.length ? Math.min(...enemies.map((e) => distance(p, e.position))) : 0;
    const crate = crates.length ? Math.min(...crates.map((c) => distance(p, c))) : Infinity;
    return 0.3 * p.y - 0.15 * Math.abs(near - range) + greed * Math.max(0, CRATE_REACH - crate);
  };
}

/** Applies `commands` to a fork, steps to the end of the script plus settling and returns it. */
function afterMoves(
  match: MatchSetup,
  commands: readonly PlannedCommand[],
): { fork: MatchSetup; ticks: number } {
  const ticks = (commands[commands.length - 1]?.atTick ?? 0) + SETTLE_TICKS;
  const fork = forkMatch(match);
  let next = 0;
  for (let t = 0; t < ticks; t++) {
    while (next < commands.length && commands[next]!.atTick <= t) {
      fork.sim.enqueue(commands[next]!.command);
      next++;
    }
    fork.sim.step();
  }
  return { fork, ticks };
}

interface Options {
  samples: number;
  weights: ScoreWeights;
  profile: PersonalityProfile;
  meter: ThinkMeter;
}

/** Largest share of a turn's work budget one shot search may use (leaves room for lookahead). */
const SEARCH_SHARE = 0.7;

/** Solver samples for the next shot search: the difficulty's cap within what is left. */
function sampleCap(diff: DifficultyProfile, opts: Options): number {
  const share = Math.ceil(opts.meter.limit * SEARCH_SHARE);
  return Math.min(diff.samples, share, opts.meter.remaining());
}

function shotsFrom(
  match: MatchSetup,
  teamId: string,
  opts: Options,
  noWind: boolean,
): ShotCandidate[] {
  return planWeaponShots(noWind ? withoutWind(match) : match, teamId, opts);
}

interface Position {
  match: MatchSetup;
  moves: PlannedCommand[];
  ticks: number;
  shots: ShotCandidate[];
}

function activeSnailOf(match: MatchSetup): Snail | undefined {
  const { state } = match.sim;
  return livingSnails(state).find((s) => s.id === state.turn.activeSnailId);
}

/** The position after walking towards the zone, if there is one to walk to. */
function marchPosition(
  match: MatchSetup,
  teamId: string,
  diff: DifficultyProfile,
  opts: Options,
  noWind: boolean,
): Position | null {
  const snail = activeSnailOf(match);
  const plan = snail && marchToHill(match, teamId, snail, diff.movementCandidates);
  if (!plan) return null;
  const { fork, ticks } = afterMoves(match, plan.commands);
  const shots = shotsFrom(fork, teamId, { ...opts, samples: sampleCap(diff, opts) }, noWind);
  return { match: fork, moves: plan.commands, ticks, shots };
}

function holdsHill(match: MatchSetup): boolean {
  const snail = activeSnailOf(match);
  return snail !== undefined && inHill(match, snail.position);
}

/** Chooses between shooting from here and moving first, per difficulty and shot quality. */
function choosePosition(
  match: MatchSetup,
  teamId: string,
  diff: DifficultyProfile,
  opts: Options,
  rng: Rng,
  noWind: boolean,
): Position {
  const here: Position = {
    match,
    moves: [],
    ticks: 0,
    shots: shotsFrom(match, teamId, { ...opts, samples: sampleCap(diff, opts) }, noWind),
  };
  const roll = rng.next();
  const march = marchPosition(match, teamId, diff, opts, noWind);
  if (march) return march;
  if (holdsHill(match)) return here;
  const bestHere = here.shots[0]?.score ?? -Infinity;
  const shove = diff.movementCandidates >= MIN_SHOVE_CANDIDATES && seekShove(here, teamId, opts);
  if (shove) return shove;
  if (opts.meter.remaining() < diff.samples / 4 || opts.meter.expired()) return here;
  // With nothing to hit from here, walking towards the enemy beats sitting the turn out.
  const stuck = bestHere <= 0;
  if (diff.movementCandidates <= 0 || bestHere >= ATTACK_THRESHOLD) return here;
  if (!stuck && roll >= diff.movementChance) return here;
  const plan = planMovement(match, teamId, {
    candidates: diff.movementCandidates,
    maxTicks: MOVE_TICKS,
    scorePosition: positionScorer(match, opts.profile.greed, stuck ? CLOSE_RANGE : IDEAL_RANGE),
  });
  if (plan.commands.length === 0) return here;
  const { fork, ticks } = afterMoves(match, plan.commands);
  const shots = shotsFrom(fork, teamId, { ...opts, samples: sampleCap(diff, opts) }, noWind);
  return stuck || (shots[0]?.score ?? -Infinity) > bestHere
    ? { match: fork, moves: plan.commands, ticks, shots }
    : here;
}

/** Walks to a shove when that clearly beats every shot from here, else null. */
function seekShove(here: Position, teamId: string, opts: Options): Position | null {
  let best: Position | null = null;
  let toBeat = Math.max(ATTACK_THRESHOLD, (here.shots[0]?.score ?? 0) + SHOVE_MARGIN);
  for (const a of shoveApproaches(here.match, teamId, opts.meter)) {
    const shooter = livingSnails(a.fork.sim.state).find(
      (s) => s.id === a.fork.sim.state.turn.activeSnailId,
    );
    if (!shooter) continue;
    const shots = meleeCandidates(a.fork, shooter, opts).sort((x, y) => y.value - x.value);
    if ((shots[0]?.score ?? -Infinity) <= toBeat) continue;
    toBeat = shots[0]!.score;
    best = { match: a.fork, moves: a.moves, ticks: a.ticks, shots };
  }
  return best;
}

/** Standard normal sample cut off at two deviations: misses stay believable, never absurd. */
function wobble(rng: Rng): number {
  return Math.min(2, Math.max(-2, gauss(rng)));
}

/** `aim` with the hand's own unsteadiness. */
function wobbled(aim: SolverAim, diff: DifficultyProfile, rng: Rng): SolverAim {
  const angle = aim.angle + wobble(rng) * diff.aimNoise.angle;
  const facing = aim.facing + wobble(rng) * diff.aimNoise.angle;
  return { angle, facing, power: aim.power * (1 + wobble(rng) * diff.aimNoise.power) };
}

/** Shot commands (aim then fire) for `cand` starting at `tick`, with aim noise per difficulty. */
function shotCommands(
  snailId: string,
  cand: ShotCandidate,
  tick: number,
  diff: DifficultyProfile,
  rng: Rng,
): PlannedCommand[] {
  let { angle, power, facing } = cand.aim;
  // A novice's wobble was already applied where its shot was checked.
  if (!cand.melee && !diff.novice) ({ angle, power, facing } = wobbled(cand.aim, diff, rng));
  power = cand.plant ? 0 : Math.min(1, Math.max(0.02, power));
  const out: PlannedCommand[] = [];
  const aim = (at: number, a: number, p: number): void => {
    out.push({ atTick: at, command: { type: 'aim', snailId, angle: a, power: p, facing } });
  };
  // Second thoughts: the aim starts off and closes in on the chosen one.
  let at = tick;
  for (let i = diff.dithers; i > 0 && !cand.melee; i--, at += DITHER_TICKS) {
    const side = i % 2 === 0 ? 1 : -1;
    aim(at, angle + side * i * DITHER_ANGLE, Math.min(1, power * (1 - side * i * DITHER_POWER)));
  }
  aim(at, angle, power);
  out.push({
    atTick: at + AIM_TO_FIRE_TICKS,
    command: { type: 'fire', snailId, weaponId: cand.weaponId },
  });
  return out;
}

/** The candidate as this player would really fire it: melee and planted charges cannot miss. */
function imperfect(
  match: MatchSetup,
  snailId: string,
  pick: ShotCandidate,
  diff: DifficultyProfile,
  options: CpuOptions,
  rng: Rng,
): ShotCandidate {
  const snails = livingSnails(match.sim.state);
  const me = snails.find((s) => s.id === snailId);
  const target = snails.find((s) => s.id === pick.targetId);
  const memory = options.memory ?? new Map();
  if (diff.novice) {
    if (pick.plant) return pick;
    const aim = pick.melee ? pick.aim : wobbled(pick.aim, diff, rng);
    const shot = { match, snailId, pick, aim };
    return { ...pick, aim: noviceAim(shot, diff.novice, memory, rng) };
  }
  if (pick.melee || !me || !target) return pick;
  const weapon = match.weapons.list().find((w) => w.id === pick.weaponId)!;
  const { state } = match.sim;
  const lands = (a: SolverAim): boolean => {
    const at = predictImpact(state, match.sim.terrain, me, weapon, a);
    return at.hitTerrain && at.position.y > state.terrain.waterLevel;
  };
  const aim = humanAim(pick.aim, me.position, target, diff.accuracy, memory, rng, lands);
  return { ...pick, aim };
}

/**
 * Plans one whole turn for `teamId`'s active snail: optionally reposition (when no good shot
 * exists from here), choose the best weapon and target from the resulting spot, add Gaussian aim
 * noise and emit `move` commands, then `aim`, then `fire`. Mastermind additionally re-ranks its
 * top shots by the best predicted enemy reply. Retreat moves go in `TurnPlan.retreat` (ticks relative
 * to the retreat phase, which starts after the shot resolves). Deterministic for the same
 * match state and config; never mutates `match`.
 * @param match - Running match in the active team's action phase.
 * @param config - Difficulty, personality and seed.
 * @param teamId - Planning team.
 * @param options - Optional emergency wall-clock deadline (`deadlineMs`); see {@link CpuOptions}.
 */
export function planTurnFor(
  match: MatchSetup,
  config: CpuConfig,
  teamId: string,
  options: CpuOptions = {},
): TurnPlan {
  const { state } = match.sim;
  const snail = livingSnails(state).find((s) => s.id === state.turn.activeSnailId);
  if (!snail || snail.teamId !== teamId) return endTurnPlan([], 0, { type: 'endTurn', teamId });
  const diff = config.casual ? CASUAL_PROFILE : DIFFICULTY_PROFILES[config.difficulty];
  const profile = PERSONALITY_PROFILES[config.personality];
  const meter = new ThinkMeter(diff.thinkBudget, options.deadlineMs);
  const opts: Options = {
    samples: diff.samples,
    weights: planWeights(profile, match, teamId),
    profile,
    meter,
  };
  const rng = turnRng(match, config.seed);
  const noWind = rng.next() < diff.ignoresWindChance;
  const pos = choosePosition(match, teamId, diff, opts, rng, noWind);
  let ranked = preferClearing(pos.match, pos.shots);
  if (diff.lookahead && ranked.length > 1) {
    ranked = rerankByReply(pos.match, snail.id, ranked, LOOKAHEAD_COUNT, profile.caution, meter);
  }
  let pick = ranked.length > 1 && rng.next() < diff.epsilon ? ranked[1] : ranked[0];
  if (!pick || pick.value < 0) {
    const me = livingSnails(pos.match.sim.state).find((s) => s.id === snail.id);
    pick = (me && digTowards(pos.match, me)) ?? undefined;
  }
  if (!pick) {
    const close = closingCommand(teamId, snail, profile, rng);
    return { ...endTurnPlan(pos.moves, pos.ticks, close), work: meter.used };
  }
  const aimed = imperfect(pos.match, snail.id, pick, diff, options, rng);
  const walk = pos.moves.map((c) => ({ ...c, atTick: c.atTick + diff.hesitation }));
  const start = pos.ticks + diff.hesitation;
  const commands = [...walk, ...shotCommands(snail.id, aimed, start, diff, rng)];
  const always = pick.plant === true || diff.wary;
  const temper = always ? { ...profile, retreatChance: 1 } : profile;
  const ticks = pick.plant ? PLANT_RETREAT_TICKS : diff.wary ? WARY_RETREAT_TICKS : undefined;
  // A snail holding the zone stays put to score, unless its own charge is about to go off.
  const stays = !pick.plant && holdsHill(pos.match);
  const moves = stays
    ? []
    : (planPostShotRetreat(match, teamId, commands, temper, rng, meter, ticks, diff.wary) ?? []);
  const retreat = retreatScript(moves, closingCommand(teamId, snail, profile, rng));
  return { commands, retreat, work: meter.used };
}
