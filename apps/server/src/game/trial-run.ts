import {
  TRIAL_PLAYER,
  TRIAL_TARGETS,
  createTrialMatch,
  dailyTrial,
  evaluateTrial,
  initialTrialProgress,
  trackTrial,
  trialAutoCommand,
  type LoadedContent,
  type MatchSetup,
  type SimEvent,
  type TrialDefinition,
} from '@snails/core';
import { trials } from '@snails/content-base';
import type { TrialRef, TrialState } from '@snails/protocol';
import type { SessionTeam } from './game-session.js';
import { loadServerContent } from './server-content.js';

/** What a {@link GameSession} needs from a solo trial. */
export interface TrialScript {
  /** Weapon selected when the trial starts. */
  readonly weaponId: string;
  /** True once the trial is won or lost. */
  readonly over: boolean;
  create(content: LoadedContent['registries']): MatchSetup;
  step(match: MatchSetup, events: readonly SimEvent[]): void;
  matchFields(): { trial: TrialRef };
}

/**
 * The definition behind a trial id; `daily` (or `daily-<today>`) is today's UTC challenge.
 * Undefined for an unknown id.
 */
export function resolveTrial(
  id: string,
  now: () => number = Date.now,
): TrialDefinition | undefined {
  const today = new Date(now()).toISOString().slice(0, 10);
  if (id === 'daily' || id === `daily-${today}`)
    return dailyTrial(today, loadServerContent().registries).trial;
  return trials.find((t) => t.id === id);
}

/** Runs the rules of one trial alongside the session and reports changes. */
export class TrialRun implements TrialScript {
  over = false;
  /** The last state sent, for members who (re)join. */
  latest: TrialState | null = null;
  private progress = initialTrialProgress();

  constructor(
    readonly def: TrialDefinition,
    private readonly report: (state: TrialState) => void,
  ) {}

  get weaponId(): string {
    return Object.keys(this.def.loadout)[0] ?? '';
  }

  /** The human team (commanded by `playerIds`) and the silent targets. */
  teams(playerIds: string[]): SessionTeam[] {
    return [
      { id: TRIAL_PLAYER, name: 'You', colour: '#f2b632', playerIds },
      { id: TRIAL_TARGETS, name: 'Targets', colour: '#8a5bd1', playerIds: [] },
    ];
  }

  create(content: LoadedContent['registries']): MatchSetup {
    return createTrialMatch(this.def, content);
  }

  matchFields(): { trial: TrialRef } {
    return { trial: { id: this.def.id, arena: this.def.arena } };
  }

  step(match: MatchSetup, events: readonly SimEvent[]): void {
    if (this.over) return;
    const { state } = match.sim;
    this.progress = trackTrial(this.progress, events);
    const result = evaluateTrial(this.def, state, this.progress);
    this.over = result.status !== 'playing';
    const auto = this.over ? null : trialAutoCommand(state);
    if (auto) match.sim.enqueue(auto);
    const targets = state.teams.find((t) => t.id === TRIAL_TARGETS)?.snails ?? [];
    const me = state.teams.find((t) => t.id === TRIAL_PLAYER)?.snails[0];
    const next: TrialState = {
      type: 'trialState',
      trialId: this.def.id,
      status: result.status,
      stars: result.stars,
      shots: this.progress.shots,
      turns: this.progress.turns,
      targets: targets.length,
      targetsLeft: targets.filter((s) => s.alive).length,
      health: Math.max(0, Math.round(me?.health ?? 0)),
    };
    if (JSON.stringify(next) === JSON.stringify(this.latest)) return;
    this.latest = next;
    this.report(next);
  }
}
