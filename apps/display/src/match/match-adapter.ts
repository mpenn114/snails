import { aimAidFor, limitAimHint } from '@snails/core';
import type { GameSnapshot, SimEvent, WeaponLaunchSpec } from '@snails/core';
import { technologies } from '@snails/content-base';
import type { MatchInit } from '@snails/render';
import { WireSnapshotMapper } from '@snails/render';
import { decodeEventBatch, decodeSnapshot, decodeTerrainHistory } from '@snails/protocol';
import type { DecodedSnapshot, ServerMessage } from '@snails/protocol';
import { EMPTY_HUD, hudFromSnapshot, suddenDeathNotice } from './hud-model';
import type { HudModel } from './hud-model';

/** The `matchStarted` server message. */
export type MatchStarted = Extract<ServerMessage, { type: 'matchStarted' }>;

/** Renderer surface the adapter drives (MatchRenderer satisfies it; tests inject a fake). */
export interface RendererPort {
  init(init: MatchInit): void;
  pushSnapshot(snapshot: GameSnapshot): unknown;
  handleEvents(events: readonly SimEvent[]): void;
  /** Applies catch-up terrain edits silently (no effects). */
  applyTerrainHistory(events: readonly SimEvent[]): void;
  /** Public per-team research entries of the latest snapshot (shimmer, persistent shell looks). */
  setResearchTeams?(teams: DecodedSnapshot['teams']): void;
}

/** Aim hint surface. */
export interface AimPort {
  set(
    aim: {
      snailId: string;
      launch?: WeaponLaunchSpec;
      motion?: { kind: string };
      melee?: { reach: number };
      angle: number;
      power: number;
    } | null,
  ): void;
}

/** Everything the adapter talks to. */
export interface MatchAdapterDeps {
  renderer: RendererPort;
  aim: AimPort;
  /** Builds the starting terrain from `matchStarted` (generation lives in the app). */
  buildInit: (m: MatchStarted) => MatchInit;
  /** Receives each new HUD model. */
  onHud: (hud: HudModel) => void;
  /** Called with `true` when the match view should appear, `false` when the lobby returns. */
  onMatchVisible: (visible: boolean) => void;
  /** A team completed a tech (live event only; never fired for catch-up snapshots). */
  onResearchRevealed?: (reveal: { teamName: string; colour: string; techId: string }) => void;
  /** A match began; carries the roster for names and statistics. */
  onMatchStart?: (m: MatchStarted) => void;
  /** Each renderable snapshot, for positions and statistics. */
  onSnapshot?: (snapshot: GameSnapshot) => void;
  /** Each live event batch (never catch-up history). */
  onEvents?: (events: readonly SimEvent[]) => void;
}

/**
 * Pure adapter from server messages to renderer, aim hint and HUD calls. Snapshots that arrive
 * before `matchStarted` are ignored; a `matchStarted` followed by a mid-match snapshot (late
 * join) renders correctly because terrain is rebuilt from the seed and snapshots are absolute.
 */
export class MatchAdapter {
  private mapper: WireSnapshotMapper | null = null;
  private last: GameSnapshot | null = null;
  private timerMs: number | null = null;
  private turnMs = 0;
  private research: DecodedSnapshot['teams'];
  private winner: HudModel['winner'] = null;
  private notice: string | null = null;
  private inMatch = false;
  private trial = false;

  constructor(private readonly deps: MatchAdapterDeps) {}

  /** Whether a match is currently shown. */
  get active(): boolean {
    return this.inMatch;
  }

  /** Handles one validated server message. */
  handle(m: ServerMessage): void {
    switch (m.type) {
      case 'matchStarted':
        return this.start(m);
      case 'snapshot':
        return this.snapshot(m);
      case 'eventBatch':
        return this.events(m);
      case 'terrainHistory':
        if (this.inMatch)
          this.deps.renderer.applyTerrainHistory(decodeTerrainHistory(m) as unknown as SimEvent[]);
        return;
      case 'turnStart':
        this.timerMs = m.durationMs;
        this.turnMs = m.durationMs;
        this.deps.aim.set(null);
        return this.refresh();
      case 'turnTimer':
        this.timerMs = m.remainingMs;
        return this.refresh();
      case 'aimPreview':
        if (this.inMatch) this.aimPreview(m);
        return;
      case 'lobbyState':
        // Mid-match roster updates (disconnect/reconnect) carry phase 'match' and must not exit.
        return m.phase === 'lobby' ? this.backToLobby() : undefined;
      default:
    }
  }

  /** Draws the active aim only as far as the shooting team's research allows. */
  private aimPreview(m: Extract<ServerMessage, { type: 'aimPreview' }>): void {
    const team = this.last?.teams.find((t) => t.snails.some((s) => s.id === m.snailId));
    const researched = this.research?.find((t) => t.id === team?.id)?.researched;
    this.deps.aim.set(limitAimHint(aimAidFor(researched, technologies), { ...m, fromEyes: true }));
  }

  private start(m: MatchStarted): void {
    this.mapper = new WireSnapshotMapper({
      seed: m.seed,
      teams: m.teams,
      terrain: m.terrain,
      initialMaxHealth: m.settings.startingHealth,
    });
    this.last = null;
    this.timerMs = null;
    this.turnMs = m.settings.turnTimeSeconds * 1000;
    this.research = undefined;
    this.winner = null;
    this.notice = null;
    this.inMatch = true;
    this.trial = m.trial !== undefined;
    this.deps.onMatchStart?.(m);
    this.deps.aim.set(null);
    this.deps.renderer.init(this.deps.buildInit(m));
    this.deps.onHud(EMPTY_HUD);
    this.deps.onMatchVisible(true);
  }

  private snapshot(m: Extract<ServerMessage, { type: 'snapshot' }>): void {
    if (!this.mapper) return;
    const decoded = decodeSnapshot(m);
    this.last = this.mapper.map(decoded);
    this.deps.renderer.setResearchTeams?.(decoded.teams);
    this.timerMs = null;
    this.research = decoded.teams;
    this.deps.onSnapshot?.(this.last);
    this.deps.renderer.pushSnapshot(this.last);
    this.refresh();
  }

  private events(m: Extract<ServerMessage, { type: 'eventBatch' }>): void {
    if (!this.inMatch) return;
    let events = decodeEventBatch(m) as unknown as SimEvent[];
    // A trial has its own result panel: no versus victory sequence.
    if (this.trial) events = events.filter((e) => e.type !== 'matchEnded');
    this.deps.renderer.handleEvents(events);
    for (const e of events) {
      if (e.type === 'matchEnded' && e.status !== 'playing') {
        const team = this.last?.teams.find((t) => t.id === e.winnerTeamId);
        this.winner =
          e.status === 'won' && team
            ? { name: team.name, colour: team.colour, ...(e.reason ? { reason: e.reason } : {}) }
            : { name: null, colour: null };
        this.deps.aim.set(null);
      } else if (e.type === 'researchCompleted') this.revealed(e.teamId, e.techId);
      else if (e.type === 'suddenDeathStarted') this.notice = suddenDeathNotice(e.kind);
    }
    this.refresh();
    this.deps.onEvents?.(events);
  }

  private revealed(teamId: string, techId: string): void {
    const team = this.last?.teams.find((t) => t.id === teamId);
    if (!team) return;
    this.deps.onResearchRevealed?.({ teamName: team.name, colour: team.colour, techId });
  }

  private backToLobby(): void {
    if (!this.inMatch) return;
    this.inMatch = false;
    this.mapper = null;
    this.last = null;
    this.winner = null;
    this.notice = null;
    this.deps.aim.set(null);
    this.deps.onHud(EMPTY_HUD);
    this.deps.onMatchVisible(false);
  }

  private refresh(): void {
    if (this.last)
      this.deps.onHud(
        hudFromSnapshot(this.last, this.timerMs, this.winner, this.notice, {
          research: this.research,
          turnMs: this.turnMs,
        }),
      );
  }
}
