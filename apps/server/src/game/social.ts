import type { GameState } from '@snails/core';
import { EMOTE_COOLDOWN_MS } from '@snails/protocol';
import type {
  EmoteId,
  PredictionCall,
  PredictionResult,
  ServerMessage,
  WireEvent,
} from '@snails/protocol';

/** The slice of the turn these features read. */
export interface TurnFacts {
  activeTeamId: string | null;
  phase: string;
  /** A shot was fired this turn. */
  fired: boolean;
  teams: { id: string; snails: { id: string; alive: boolean }[] }[];
}

/** Reads the turn facts out of the match state. */
export function turnFacts(state: GameState): TurnFacts {
  const { turn, teams } = state;
  return {
    activeTeamId: turn.activeTeamId,
    phase: turn.phase,
    fired: turn.fired === true,
    teams: teams.map((t) => ({
      id: t.id,
      snails: t.snails.map((s) => ({ id: s.id, alive: s.alive })),
    })),
  };
}

/** A phone taking part. */
export interface Fan {
  id: string;
  name: string;
  teamIds: readonly string[];
}

/** Points for a right call, before the streak bonus. */
export const CALL_POINTS: Record<PredictionCall, number> = { miss: 1, hit: 2, kill: 5 };
/** Most extra points a streak adds to one right call. */
export const MAX_STREAK_BONUS = 3;

interface Standing {
  name: string;
  teamId: string;
  points: number;
  streak: number;
  call?: PredictionCall;
}

/**
 * Emotes and predictions of waiting players. Purely cosmetic: it reads the match and sends
 * messages, and nothing here reaches the simulation.
 */
export class Social {
  private readonly standings = new Map<string, Standing>();
  private readonly lastEmote = new Map<string, number>();
  private shooter: string | null = null;
  private fired = false;
  private hit = false;
  private kill = false;

  constructor(
    private readonly turn: () => TurnFacts,
    private readonly send: (msg: ServerMessage) => void,
    private readonly now: () => number = Date.now,
  ) {}

  /** Shows a reaction, at most one per player per cooldown. */
  emote(fan: Fan, emote: EmoteId): boolean {
    const at = this.now();
    if (at - (this.lastEmote.get(fan.id) ?? -Infinity) < EMOTE_COOLDOWN_MS) return false;
    this.lastEmote.set(fan.id, at);
    const team = this.turn().teams.find((t) => fan.teamIds.includes(t.id));
    const snailId = team?.snails.find((s) => s.alive)?.id;
    this.send({
      type: 'emoteShown',
      emote,
      playerId: fan.id,
      ...(snailId ? { snailId } : {}),
    });
    return true;
  }

  /** Records a call: once per turn, not on your own turn, and only before the shot. */
  predict(fan: Fan, call: PredictionCall): boolean {
    const { activeTeamId, phase, fired } = this.turn();
    const teamId = fan.teamIds[0];
    if (!teamId || !activeTeamId || fan.teamIds.includes(activeTeamId)) return false;
    if (fired || (phase !== 'intro' && phase !== 'action')) return false;
    const s = this.standings.get(fan.id) ?? { name: fan.name, teamId, points: 0, streak: 0 };
    if (s.call) return false;
    this.standings.set(fan.id, { ...s, call });
    return true;
  }

  /** Watches the turn's events for a shot and what it did to other teams. */
  observe(events: readonly WireEvent[]): void {
    if (this.turn().fired) this.fired = true;
    for (const e of events) {
      if (e.type === 'snailDied' && e.teamId !== this.shooter) this.kill = true;
      if (e.type === 'snailDamaged' && e.cause !== 'suddenDeath') {
        if (this.teamOf(e.snailId) !== this.shooter) this.hit = true;
      }
    }
  }

  /** A new turn: settle the last one and start watching this one. */
  turnStarted(): void {
    this.settle();
    this.shooter = this.turn().activeTeamId;
  }

  /** Scores the open calls (also used when the match ends). */
  settle(): void {
    const outcome: PredictionResult['outcome'] = !this.fired
      ? 'void'
      : this.kill
        ? 'kill'
        : this.hit
          ? 'hit'
          : 'miss';
    const called = [...this.standings.values()].some((s) => s.call);
    const report = [...this.standings].map(([playerId, s]) => ({ playerId, ...s }));
    this.fired = this.hit = this.kill = false;
    if (!called) return;
    for (const r of report) {
      if (r.call && outcome !== 'void') {
        const right = r.call === outcome;
        r.streak = right ? r.streak + 1 : 0;
        if (right) r.points += CALL_POINTS[r.call] + Math.min(MAX_STREAK_BONUS, r.streak - 1);
      }
      const { playerId, ...keep } = r;
      delete keep.call;
      this.standings.set(playerId, keep);
    }
    this.send({ type: 'predictionResult', outcome, standings: report });
  }

  private teamOf(snailId: string): string | undefined {
    return this.turn().teams.find((t) => t.snails.some((s) => s.id === snailId))?.id;
  }
}
