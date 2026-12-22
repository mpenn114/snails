import type { SimEvent } from '../sim/events.js';
import type { Command } from '../sim/types.js';
import type { GameState } from '../state/types.js';
import { TRIAL_PLAYER, TRIAL_TARGETS } from './match.js';
import type { TrialDefinition } from './schema.js';

/** What the evaluator has to remember between steps. Plain JSON. */
export interface TrialProgress {
  /** Shots the player has fired. */
  shots: number;
  /** Player turns begun (the first counts). */
  turns: number;
  /** Targets that died, and those of them that drowned. */
  dead: string[];
  drowned: string[];
  /** Number of targets that had already died before the latest shot. */
  deadBeforeShot: number;
}

/** Progress of a trial that has just started. */
export function initialTrialProgress(): TrialProgress {
  return { shots: 0, turns: 1, dead: [], drowned: [], deadBeforeShot: 0 };
}

/** Folds one step's events into the progress (returns a new object). Pure. */
export function trackTrial(progress: TrialProgress, events: readonly SimEvent[]): TrialProgress {
  const p = { ...progress, dead: [...progress.dead], drowned: [...progress.drowned] };
  for (const e of events) {
    if (e.type === 'turnStarted' && e.teamId === TRIAL_PLAYER) p.turns += 1;
    else if (e.type === 'projectileFired' || e.type === 'meleeStruck') {
      // Every projectile of one trigger pull counts once.
      if (e.type === 'meleeStruck' || !events.slice(0, events.indexOf(e)).some(isShot)) {
        p.shots += 1;
        p.deadBeforeShot = p.dead.length;
      }
    } else if (e.type === 'snailDrowned') p.drowned.push(e.snailId);
    else if (e.type === 'snailDied' && e.teamId === TRIAL_TARGETS) p.dead.push(e.snailId);
  }
  return p;
}

function isShot(e: SimEvent): boolean {
  return e.type === 'projectileFired';
}

/** Outcome of a trial right now. `stars` is 0 unless `status` is `won`. */
export interface TrialResult {
  status: 'playing' | 'won' | 'lost';
  stars: 0 | 1 | 2 | 3;
}

const PLAYING: TrialResult = { status: 'playing', stars: 0 };
const LOST: TrialResult = { status: 'lost', stars: 0 };

/** Nothing is moving that could still change the outcome. */
function atRest(state: GameState): boolean {
  const phase = state.turn.phase;
  return phase !== 'fire' && phase !== 'resolve' && state.projectiles.length === 0;
}

function objectiveMet(def: TrialDefinition, state: GameState, p: TrialProgress): boolean {
  const o = def.objective;
  const targets = state.teams.find((t) => t.id === TRIAL_TARGETS)?.snails ?? [];
  const allDead = targets.length > 0 && targets.every((s) => !s.alive);
  if (o.type === 'destroy') return allDead;
  if (o.type === 'drown') return allDead && targets.every((s) => p.drowned.includes(s.id));
  if (o.type === 'oneShot') return allDead && p.deadBeforeShot === 0;
  const me = state.teams.find((t) => t.id === TRIAL_PLAYER)?.snails[0];
  if (!me?.alive) return false;
  if (o.type === 'survive') return p.turns > o.turns;
  const flat = Math.hypot(me.position.x - o.x, me.position.z - o.z);
  return flat <= o.radius && me.grounded !== false;
}

/** Stars for a cleared trial, from the par metric. */
export function trialStars(def: TrialDefinition, state: GameState, p: TrialProgress): 1 | 2 | 3 {
  const { metric, three, two } = def.par;
  if (metric === 'health') {
    const health = state.teams.find((t) => t.id === TRIAL_PLAYER)?.snails[0]?.health ?? 0;
    return health >= three ? 3 : health >= two ? 2 : 1;
  }
  const used = metric === 'shots' ? p.shots : p.turns;
  return used <= three ? 3 : used <= two ? 2 : 1;
}

/** Whether the trial is still running, won (with stars) or lost. Pure. */
export function evaluateTrial(
  def: TrialDefinition,
  state: GameState,
  p: TrialProgress,
): TrialResult {
  const me = state.teams.find((t) => t.id === TRIAL_PLAYER)?.snails[0];
  if (!me?.alive) return LOST;
  if (!atRest(state)) return PLAYING;
  if (objectiveMet(def, state, p)) return { status: 'won', stars: trialStars(def, state, p) };
  if (p.turns > def.maxTurns) return LOST;
  if (def.objective.type === 'oneShot' && p.shots > 0) return LOST;
  return PLAYING;
}

/** The command a trial host submits for the targets: they never act, so their turns are ended. */
export function trialAutoCommand(state: GameState): Command | null {
  if (state.turn.activeTeamId !== TRIAL_TARGETS || state.turn.phase !== 'action') return null;
  return { type: 'endTurn', teamId: TRIAL_TARGETS };
}
