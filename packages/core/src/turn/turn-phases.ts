import { findSnail } from '../entities/snail.js';
import { objectsBusy } from '../objects/object-rules.js';
import { teamStat } from '../research/tech-effects.js';
import type { GameState, MatchStatus, Snail, Team, TurnPhase } from '../state/types.js';
import type { SimEvent } from '../sim/events.js';
import type { SimContext } from '../sim/types.js';
import { rollWind, type WindConfig, DEFAULT_WIND_CONFIG } from '../sim/wind.js';
import type { Rng } from '../rng.js';
import {
  evaluateMatch,
  evaluateResearchRace,
  evaluateTurnLimit,
  resolveDraw,
} from '../rules/win.js';
import { evaluateHill, scheduleRespawns, scoreHill } from '../rules/hill.js';
import { SHELL_EMERGE_SECONDS } from './stance.js';

/** Durations (seconds) and thresholds for the turn state machine. */
export interface TurnConfig {
  introDuration: number;
  actionDuration: number;
  resolveDelay: number;
  retreatDuration: number;
  /** Max seconds to wait for snails to come to rest. */
  settleTimeout: number;
  /** Speed (m/s) below which a snail counts as at rest. */
  restEpsilon: number;
  /** Turn cap: once this many turns have ended, the match is decided by total health. Undefined = unlimited. */
  maxTurns?: number;
  /** Lazy start: the action timer only runs after the turn's first input (default off). */
  lazyStart?: boolean;
}

/** Default turn configuration. */
export const DEFAULT_TURN_CONFIG: TurnConfig = {
  introDuration: 1.2,
  actionDuration: 45,
  resolveDelay: 0.6,
  retreatDuration: 3,
  settleTimeout: 10,
  restEpsilon: 0.05,
};

type Emit = (event: SimEvent) => void;

/**
 * Picks the next team's snail to act, and advances that team's round-robin cursor.
 *
 * Teams rotate in `state.teams` order, starting after `state.turn.activeTeamId` and wrapping;
 * teams with no living snail are skipped. Within the chosen team, the snail at
 * `team.nextSnailIndex` (or the next living one after it, wrapping) acts, and the cursor moves
 * just past it, so each team cycles its own snails independently of the others.
 *
 * With no active team (first turn) the scan starts at team 0. If only one team has living
 * snails, that team is returned again. Returns null when no team has a living snail (the win
 * condition is handled elsewhere, M1-20). Mutates only the chosen team's `nextSnailIndex`.
 */
export function selectNextActive(state: GameState): { teamId: string; snailId: string } | null {
  const teams = state.teams;
  const cur = teams.findIndex((t) => t.id === state.turn.activeTeamId);
  for (let i = 1; i <= teams.length; i++) {
    const team = teams[(cur + i + teams.length) % teams.length];
    const snail = team ? takeNextLivingSnail(team) : undefined;
    if (team && snail) return { teamId: team.id, snailId: snail.id };
  }
  return null;
}

/**
 * Who {@link selectNextActive} would pick after the current turn, without advancing any cursor.
 * For displays ("next up"); a death in the meantime can still change the answer.
 */
export function peekNextActive(state: {
  teams: readonly Team[];
  turn: { activeTeamId: string | null };
}): { teamId: string; snailId: string } | null {
  const teams = state.teams;
  const cur = teams.findIndex((t) => t.id === state.turn.activeTeamId);
  for (let i = 1; i <= teams.length; i++) {
    const team = teams[(cur + i + teams.length) % teams.length];
    const idx = team ? nextLivingIndex(team) : -1;
    if (team && idx >= 0) return { teamId: team.id, snailId: (team.snails[idx] as Snail).id };
  }
  return null;
}

/** Index of the next living snail from the team's cursor, or -1. */
function nextLivingIndex(team: Team): number {
  const n = team.snails.length;
  for (let j = 0; j < n; j++) {
    const idx = (team.nextSnailIndex + j) % n;
    if (team.snails[idx]?.alive) return idx;
  }
  return -1;
}

/** Returns the next living snail of `team` from its cursor, advancing the cursor past it. */
function takeNextLivingSnail(team: Team): Snail | undefined {
  const idx = nextLivingIndex(team);
  if (idx < 0) return undefined;
  team.nextSnailIndex = (idx + 1) % team.snails.length;
  return team.snails[idx];
}

/** Changes phase, resetting the phase timer, and emits `phaseChanged`. */
export function setPhase(state: GameState, to: TurnPhase, emit: Emit): void {
  const from = state.turn.phase;
  state.turn.phase = to;
  state.turn.phaseTime = 0;
  emit({ type: 'phaseChanged', from, to });
}

/** Seeded wind source for turns: the wind RNG stream and the wind rules. */
export interface TurnWind {
  rng: Rng;
  config: WindConfig;
}

/**
 * Begins the current turn in the intro phase (call once for the first turn). When `wind` is
 * given, the wind is rolled for this turn first and `windChanged` is emitted.
 */
export function startTurn(state: GameState, config: TurnConfig, emit: Emit, wind?: TurnWind): void {
  if (wind) {
    const preRolled = state.research !== undefined && state.research !== 'off';
    state.wind =
      (preRolled ? state.nextWind : undefined) ?? rollWind(state.wind, wind.rng, wind.config);
    if (preRolled) state.nextWind = rollWind(state.wind, wind.rng, wind.config);
    emit({ type: 'windChanged', strength: state.wind.strength, direction: state.wind.direction });
  }
  const t = state.turn;
  t.phase = 'intro';
  t.phaseTime = 0;
  t.fired = false;
  delete t.uses;
  delete t.inputStarted;
  delete t.damageDealt;
  t.timeRemaining = config.actionDuration;
  emit({
    type: 'turnStarted',
    teamId: t.activeTeamId,
    snailId: t.activeSnailId,
    turnNumber: t.turnNumber,
  });
}

/** Marks that the active snail fired: action -> fire. No-op outside action. */
export function notifyFired(state: GameState, emit: Emit = () => undefined): void {
  if (state.turn.phase !== 'action') return;
  state.turn.fired = true;
  setPhase(state, 'fire', emit);
}

/**
 * Ends the turn early from action. After a shot this goes to retreat (the snail may pull into
 * its shell); before any shot it goes straight to settle. In retreat it cuts the retreat short.
 */
export function requestEndTurn(state: GameState, emit: Emit = () => undefined): void {
  const { phase } = state.turn;
  if (phase !== 'action' && phase !== 'retreat') return;
  setPhase(state, phase === 'action' && state.turn.fired ? 'retreat' : 'settle', emit);
}

/** True while a same-turn delayed effect (flare strike, lit radish) is still to go off. */
function delayedPending(state: GameState): boolean {
  return (state.scheduled ?? []).some((s) => s.secondsLeft !== undefined);
}

function allAtRest(state: GameState, eps: number): boolean {
  return (
    !objectsBusy(state) &&
    !delayedPending(state) &&
    state.teams.every((t) =>
      t.snails.every((s) => {
        const v = s.velocity;
        return !s.alive || Math.hypot(v.x, v.y, v.z) < eps;
      }),
    ) &&
    state.crates.every((c) => c.grounded)
  );
}

/** Ends the match: records the outcome on `state.match` and emits `matchEnded`. */
function endMatch(state: GameState, status: MatchStatus, emit: Emit): void {
  state.match = status;
  const { winnerTeamId, reason } = status;
  emit({
    type: 'matchEnded',
    status: status.status,
    ...(winnerTeamId === null ? {} : { winnerTeamId }),
    ...(reason ? { reason } : {}),
  });
}

function endTurn(state: GameState, config: TurnConfig, emit: Emit, wind?: TurnWind): void {
  emit({ type: 'turnEnded', teamId: state.turn.activeTeamId, turnNumber: state.turn.turnNumber });
  scoreHill(state, state.turn.activeTeamId, emit);
  scheduleRespawns(state);
  const elimination = resolveDraw(state, evaluateMatch(state));
  const hill = evaluateHill(state);
  const outcome =
    hill.status !== 'playing'
      ? hill
      : elimination.status === 'playing'
        ? evaluateTurnLimit(state, config.maxTurns)
        : elimination;
  if (outcome.status !== 'playing') {
    endMatch(state, outcome, emit);
    return;
  }
  const next = selectNextActive(state);
  if (!next) return;
  state.turn.activeTeamId = next.teamId;
  state.turn.activeSnailId = next.snailId;
  state.turn.turnNumber += 1;
  emit({ type: 'phaseChanged', from: state.turn.phase, to: 'intro' });
  startTurn(state, config, emit, wind);
}

/** Intro to action; a shelled snail takes longer because it has to come out first. */
function advanceIntro(state: GameState, config: TurnConfig, emit: Emit): void {
  const snail = findSnail(state, state.turn.activeSnailId ?? '');
  const extra = snail?.shelled === true ? SHELL_EMERGE_SECONDS : 0;
  if (state.turn.phaseTime < config.introDuration + extra) return;
  if (snail) delete snail.shelled;
  setPhase(state, 'action', emit);
}

/**
 * Advances the turn state machine by `dt` seconds. `wind`, if given, is rolled at each new turn.
 */
export function advanceTurn(
  state: GameState,
  config: TurnConfig,
  dt: number,
  emit: Emit,
  wind?: TurnWind,
  retreatBonus?: number,
): void {
  if (state.match.status !== 'playing') return;
  const race = evaluateResearchRace(state);
  if (race.status !== 'playing') {
    endMatch(state, race, emit);
    return;
  }
  const t = state.turn;
  t.phaseTime += dt;
  switch (t.phase) {
    case 'intro':
      advanceIntro(state, config, emit);
      break;
    case 'action':
      if (config.lazyStart === true && t.inputStarted !== true) break;
      t.timeRemaining = Math.max(0, t.timeRemaining - dt);
      if (t.timeRemaining === 0) setPhase(state, 'settle', emit);
      break;
    case 'fire':
      if (state.projectiles.length === 0 && !objectsBusy(state)) setPhase(state, 'resolve', emit);
      break;
    case 'resolve':
      if (t.phaseTime >= config.resolveDelay) setPhase(state, 'retreat', emit);
      break;
    case 'retreat':
      // A lit fuse keeps the retreat open, so there is time to get clear.
      if (t.phaseTime >= config.retreatDuration + (retreatBonus ?? 0) && !delayedPending(state))
        setPhase(state, 'settle', emit);
      break;
    case 'settle':
      if (allAtRest(state, config.restEpsilon) || t.phaseTime >= config.settleTimeout) {
        endTurn(state, config, emit, wind);
      }
      break;
  }
}

/**
 * Creates a system for `Simulation.addSystem` driving the turn phases. Wind is rolled from the
 * simulation's wind stream at each new turn using `windConfig`.
 */
export function turnSystem(
  config: TurnConfig = DEFAULT_TURN_CONFIG,
  windConfig: WindConfig = DEFAULT_WIND_CONFIG,
): (ctx: SimContext) => void {
  return (ctx) => {
    const team = ctx.state.turn.activeTeamId;
    const bonus =
      team === null
        ? 0
        : teamStat(ctx.state, ctx.techs, team, 'moveBudgetSeconds', config.retreatDuration) -
          config.retreatDuration;
    advanceTurn(
      ctx.state,
      config,
      ctx.dt,
      ctx.emit,
      { rng: ctx.rng.wind, config: windConfig },
      bonus,
    );
  };
}
