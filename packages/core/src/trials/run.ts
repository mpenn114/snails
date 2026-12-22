import type { ContentRegistries } from '../content/registries.js';
import type { MatchSetup } from '../sim/match.js';
import {
  evaluateTrial,
  initialTrialProgress,
  trackTrial,
  trialAutoCommand,
  type TrialProgress,
  type TrialResult,
} from './evaluate.js';
import { createTrialMatch, TRIAL_PLAYER } from './match.js';
import type { TrialAction, TrialDefinition } from './schema.js';

/** Steps allowed for one action before giving up. */
const MAX_TICKS = 3600;
const AIM_TICKS = 6;

/** A trial being played by script. */
export interface TrialRun {
  match: MatchSetup;
  progress: TrialProgress;
  result: TrialResult;
}

/** Starts a scripted run of a trial. */
export function startTrialRun(def: TrialDefinition, registries: ContentRegistries): TrialRun {
  const match = createTrialMatch(def, registries);
  return { match, progress: initialTrialProgress(), result: { status: 'playing', stars: 0 } };
}

function stepRun(def: TrialDefinition, run: TrialRun): void {
  const auto = trialAutoCommand(run.match.sim.state);
  if (auto) run.match.sim.enqueue(auto);
  run.progress = trackTrial(run.progress, run.match.sim.step());
  run.result = evaluateTrial(def, run.match.sim.state, run.progress);
}

function ready(run: TrialRun): boolean {
  const { turn } = run.match.sim.state;
  return turn.activeTeamId === TRIAL_PLAYER && turn.phase === 'action';
}

/** Steps until `done`, the trial is decided, or the tick budget runs out. */
function stepUntil(def: TrialDefinition, run: TrialRun, done: () => boolean): void {
  for (let i = 0; i < MAX_TICKS && run.result.status === 'playing' && !done(); i++) {
    stepRun(def, run);
  }
}

function perform(def: TrialDefinition, run: TrialRun, action: TrialAction): void {
  const { sim } = run.match;
  const snailId = `${TRIAL_PLAYER}:0`;
  if (action.type === 'end') {
    sim.enqueue({ type: 'endTurn', teamId: TRIAL_PLAYER });
    stepRun(def, run);
  } else if (action.type === 'fire') {
    const { angle, power, facing } = action;
    sim.enqueue({ type: 'aim', snailId, angle, power, facing });
    sim.enqueue({ type: 'fire', snailId, weaponId: action.weapon });
    stepRun(def, run);
    // Close the turn as soon as the retreat opens.
    stepUntil(def, run, () => sim.state.turn.phase === 'retreat' || ready(run));
    if (sim.state.turn.phase === 'retreat') sim.enqueue({ type: 'endTurn', teamId: TRIAL_PLAYER });
    stepRun(def, run);
  } else {
    sim.enqueue({ type: 'aim', snailId, angle: 0, power: 0.5, facing: action.facing });
    for (let i = 0; i < AIM_TICKS; i++) stepRun(def, run);
    sim.enqueue({
      type: 'move',
      snailId,
      direction: 1,
      jump: action.hop === 'jump',
      backflip: action.hop === 'backflip',
    });
    for (let i = 0; i < action.ticks; i++) stepRun(def, run);
    sim.enqueue({ type: 'move', snailId, direction: 0 });
    for (let i = 0; i < 90; i++) stepRun(def, run);
  }
}

/**
 * Plays one action: waits for the player's turn, performs it and lets the world settle far
 * enough for the next decision. Mutates and returns `run`.
 */
export function playTrialAction(
  def: TrialDefinition,
  run: TrialRun,
  action: TrialAction,
): TrialRun {
  stepUntil(def, run, () => ready(run));
  if (run.result.status !== 'playing') return run;
  perform(def, run, action);
  stepUntil(def, run, () => ready(run));
  return run;
}

/** Plays a whole scripted solution and returns the final run. Deterministic. */
export function runTrialSolution(
  def: TrialDefinition,
  registries: ContentRegistries,
  actions: readonly TrialAction[],
): TrialRun {
  const run = startTrialRun(def, registries);
  for (const a of actions) playTrialAction(def, run, a);
  return run;
}
