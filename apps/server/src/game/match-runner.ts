import { TrialRun } from './trial-run.js';
import { LoadHold } from './load-hold.js';
import type { TrialDefinition } from '@snails/core';
import {
  isTerrainEvent,
  type MatchSettings,
  type ServerMessage,
  type WireEvent,
} from '@snails/protocol';
import type { IntentMessage, SocialMessage } from '../net/connection.js';
import { sanitiseName } from '@snails/protocol';
import { createCpuPlayer, type CpuPlayer } from '@snails/ai';
import type { CpuTeam } from '../rooms/cpu-teams.js';
import { CPU_HATS } from '../rooms/cpu-teams.js';
import type { ActiveMatch, Member, Room } from '../rooms/room.js';
import { GameSession, type SessionClock, type SessionTeam } from './game-session.js';
import { clamp, HALF_PI } from './intent.js';
import { TEAM_COLOUR_PALETTE } from './palette.js';
import { filterMessage, seesRivals } from './privacy.js';
import { Social } from './social.js';

export { TEAM_COLOUR_PALETTE } from './palette.js';

/** Options for {@link MatchRunner} (all optional; tests inject fakes). */
export interface MatchRunnerOptions {
  /** Session clock (default real timers). */
  clock?: SessionClock;
  /** Wall clock in ms for throttling. Default `Date.now`. */
  now?: () => number;
  /** Draws who moves first. Default `Math.random`. */
  random?: () => number;
  setTimeout?: (fn: () => void, ms: number) => unknown;
  clearTimeout?: (h: unknown) => void;
  /** Minimum gap between `aimPreview` relays in ms. Default 66 (~15 Hz). */
  aimIntervalMs?: number;
  /** Minimum gap between `not_your_turn` errors per player in ms. Default 1000. */
  rejectIntervalMs?: number;
  /** Grace before auto-ending the turn of a team with nobody connected. Default 10000. */
  absentTurnGraceMs?: number;
  /** Think time before a CPU's first command each turn in ms. Default 1000; tests use 0. */
  cpuThinkMs?: number;
  /** How long the final state stays up (winner screen) before the room returns to the lobby. Default 30000 (rematch buttons end it sooner). */
  endHoldMs?: number;
  /**
   * Longest the first turn waits for the TV and the active phone to report `loaded`, ms.
   * Default 0: no waiting (the app passes 8000).
   */
  loadHoldMs?: number;
  /** Play this solo trial instead of a versus match. */
  trial?: TrialDefinition;
}

/**
 * Builds session teams (team to player ids) from the controllers in a lobby. Every team gets a
 * distinct colour: a member's chosen colour goes to their first team only (hot-seat phones own
 * several teams); other teams take the first palette colour nobody has claimed.
 */
export function buildTeams(
  members: readonly Member[],
  cpus: readonly CpuTeam[] = [],
): SessionTeam[] {
  const controllers = members.filter((m) => m.role === 'controller');
  const claimed = new Set<string>(cpus.map((c) => c.colour.toLowerCase()));
  const chosen = new Map<string, string>();
  for (const m of controllers) {
    const c = m.colour?.toLowerCase();
    const first = m.teamIds[0];
    if (c && first && !claimed.has(c) && !chosen.has(first)) {
      claimed.add(c);
      chosen.set(first, m.colour ?? c);
    }
  }
  const teams = new Map<string, SessionTeam>();
  for (const m of controllers) {
    for (const teamId of m.teamIds) {
      let t = teams.get(teamId);
      if (!t) {
        let colour = chosen.get(teamId);
        if (!colour) {
          colour =
            TEAM_COLOUR_PALETTE.find((c) => !claimed.has(c)) ??
            TEAM_COLOUR_PALETTE[teams.size % TEAM_COLOUR_PALETTE.length] ??
            '#888888';
          claimed.add(colour.toLowerCase());
        }
        const own = m.teamIds[0] === teamId;
        const label = m.teamName || teamId;
        t = {
          id: teamId,
          name: own ? label : sanitiseName(`${label} ${teamId}`),
          colour,
          playerIds: [],
          ...(own && m.hat ? { hat: m.hat } : {}),
          ...(own && m.snailNames && m.snailNames.length > 0
            ? { snailNames: [...m.snailNames] }
            : {}),
        };
        teams.set(teamId, t);
      }
      t.playerIds.push(m.id);
    }
  }
  for (const c of cpus)
    teams.set(c.id, {
      id: c.id,
      name: c.name,
      colour: c.colour,
      hat: CPU_HATS[c.personality],
      playerIds: [],
    });
  return [...teams.values()];
}

/** Wall-clock emergency cutoff (ms) for one CPU turn plan; the work budget normally ends it first. */
const CPU_DEADLINE_MS = 200;

/** One {@link CpuPlayer} per CPU team, seeded with the match seed plus the team's index. */
function buildCpuPlayers(
  teams: readonly SessionTeam[],
  cpus: readonly CpuTeam[],
  seed: number,
): Map<string, CpuPlayer> {
  const out = new Map<string, CpuPlayer>();
  for (const c of cpus) {
    const index = teams.findIndex((t) => t.id === c.id);
    const { difficulty, personality } = c;
    out.set(
      c.id,
      createCpuPlayer(
        { difficulty, personality, seed: seed + index },
        { deadlineMs: CPU_DEADLINE_MS },
      ),
    );
  }
  return out;
}

/** Teams whose private research a member may see: controllers see their own, displays none. */
function viewerTeams(member: Member): readonly string[] {
  return member.role === 'controller' ? member.teamIds : [];
}

const isScreen = (member: Member): boolean => member.role === 'display';

/**
 * Runs one match for a room: owns the {@link GameSession}, broadcasts its output to every
 * client, authorises intents (`perPlayer`: the turn's rotating commander; `hotSeat`: any phone
 * bound to the active team) and relays throttled aim previews.
 */
export class MatchRunner implements ActiveMatch {
  private readonly session: GameSession;
  private latest: ServerMessage | null = null;
  private lastInventory = '';
  /**
   * Ordered wire-form terrain events of the whole match, replayed to late clients. A match has at
   * most a few hundred carves/collapses (a few hundred KB), so it is kept unbounded.
   */
  private readonly terrainLog: WireEvent[] = [];
  private readonly lastReject = new Map<string, number>();
  private pendingAim: { msg: ServerMessage; from: string } | null = null;
  private aimTimer: unknown = null;
  private lastAimAt = Number.NEGATIVE_INFINITY;
  private stopped = false;
  private skipTimer: unknown = null;
  private endTimer: unknown = null;
  private hold: LoadHold | null = null;
  private readonly teamPlayers = new Map<string, string[]>();
  private readonly now: () => number;
  private readonly fans: Social;
  private readonly trial: TrialRun | null;

  constructor(
    private readonly room: Room,
    settings: MatchSettings,
    members: readonly Member[],
    private readonly opts: MatchRunnerOptions = {},
  ) {
    this.now = opts.now ?? Date.now;
    this.fans = new Social(
      () => this.session.turnView(),
      (msg) => this.broadcast(msg),
      this.now,
    );
    const def = opts.trial;
    this.trial = def ? new TrialRun(def, (s) => this.broadcast(s)) : null;
    const cpus = def ? [] : room.cpuTeams;
    const teams = this.trial
      ? this.trial.teams(members.filter((m) => m.role === 'controller').map((m) => m.id))
      : buildTeams(members, cpus);
    for (const t of teams) this.teamPlayers.set(t.id, t.playerIds);
    this.session = new GameSession({
      settings,
      teams,
      // Whoever moves first is drawn afresh each match; trials keep their own order.
      firstTeam: this.trial ? 0 : Math.floor((opts.random ?? Math.random)() * teams.length),
      ...(this.trial ? { trial: this.trial } : {}),
      ...(opts.clock ? { clock: opts.clock } : {}),
      cpuPlayers: buildCpuPlayers(teams, cpus, settings.seed),
      ...(opts.cpuThinkMs !== undefined ? { cpuThinkMs: opts.cpuThinkMs } : {}),
      isConnected: (id) => this.isTeamPresent([id]),
      onSnapshot: (s) => {
        this.latest = s;
        this.broadcast(s);
        this.broadcastInventory();
      },
      onEvents: (b) => {
        for (const e of b.events) if (isTerrainEvent(e)) this.terrainLog.push(e);
        this.broadcast(b);
        this.fans.observe(b.events);
      },
      onTurnStart: (i) => {
        this.fans.turnStarted();
        this.broadcast({ type: 'turnStart', ...i });
        this.membersChanged();
      },
      onTurnTimer: (remainingMs) => this.broadcast({ type: 'turnTimer', remainingMs }),
      onMatchEnd: () => {
        this.fans.settle();
        this.scheduleEnd();
      },
    });
    this.latest = this.session.snapshot();
    this.broadcast(this.session.matchStartedMessage());
    this.broadcast(this.latest);
    this.broadcastInventory();
    this.hold = this.holdForLoading();
    this.hold.check();
  }

  private holdForLoading(): LoadHold {
    const go = (): void => {
      this.session.start();
      this.membersChanged();
    };
    return new LoadHold(() => this.screensToAwait(), go, {
      capMs: this.opts.loadHoldMs ?? 0,
      ...(this.opts.setTimeout ? { setTimeout: this.opts.setTimeout } : {}),
      ...(this.opts.clearTimeout ? { clearTimeout: this.opts.clearTimeout } : {}),
    });
  }

  /** Connected clients whose loading holds up the first turn: every TV and the active phone. */
  private screensToAwait(): string[] {
    const commander = this.session.nextCommander;
    return [...this.room.members.values()]
      .filter((m) => m.connected && (m.role === 'display' || m.id === commander))
      .map((m) => m.id);
  }

  /** A client finished loading the match. */
  loaded(member: Member): void {
    this.hold?.loaded(member.id);
  }

  /** Sends `matchStarted`, the terrain history, a fresh snapshot and the current turn state to a (re)joining member. */
  catchUp(member: Member): void {
    member.send(this.session.matchStartedMessage());
    if (this.terrainLog.length > 0)
      member.send({
        type: 'terrainHistory',
        tick: this.session.tick,
        events: [...this.terrainLog],
      });
    member.send(filterMessage(this.session.snapshot(), viewerTeams(member), isScreen(member)));
    this.deliver(member, this.session.inventoryMessage());
    if (this.trial?.latest) member.send(this.trial.latest);
    const turn = this.session.currentTurn();
    // The first turn has not been announced while screens are still loading.
    if (!turn || this.hold?.holding) return;
    member.send({ type: 'turnStart', ...turn.info });
    if (turn.remainingMs !== null)
      member.send({ type: 'turnTimer', remainingMs: turn.remainingMs });
  }

  /**
   * Turn-skip policy: when nobody on the active team is connected, end that turn after the
   * grace period (the turn timer may end it sooner). Re-evaluated on every connect/disconnect
   * and turn start.
   */
  membersChanged(): void {
    if (this.hold?.holding) return this.hold.check();
    this.clearSkip();
    const teamId = this.session.activeTeamId;
    if (this.stopped || !teamId) return;
    const ids = this.teamPlayers.get(teamId) ?? [];
    if (this.isTeamPresent(ids)) return;
    this.armSkip(teamId, ids[0], this.opts.absentTurnGraceMs ?? 10_000);
  }

  private isTeamPresent(ids: readonly string[]): boolean {
    for (const m of this.room.members.values()) if (ids.includes(m.id) && m.connected) return true;
    return false;
  }

  private armSkip(teamId: string, playerId: string | undefined, ms: number): void {
    if (playerId === undefined) return;
    this.skipTimer = (this.opts.setTimeout ?? setTimeout)(() => {
      this.skipTimer = null;
      if (this.stopped || this.session.activeTeamId !== teamId) return;
      const res = this.session.applyIntent(playerId, { type: 'endTurn' });
      // Intro/other phases refuse the end; retry shortly until the action phase.
      if (!res.ok && res.reason === 'wrong_phase') this.armSkip(teamId, playerId, 1000);
    }, ms);
  }

  private clearSkip(): void {
    if (this.skipTimer !== null) (this.opts.clearTimeout ?? clearTimeout)(this.skipTimer as never);
    this.skipTimer = null;
  }

  /** Takes an emote or prediction from a playing phone. */
  social(member: Member, msg: SocialMessage): void {
    if (this.stopped) return;
    if (msg.type === 'emote') this.fans.emote(member, msg.emote);
    else this.fans.predict(member, msg.call);
  }

  /** Authorises and applies an intent; relays aim previews. */
  intent(member: Member, intent: IntentMessage): void {
    if (this.stopped) return;
    const res = this.session.applyIntent(member.id, intent);
    if (!res.ok) {
      if (res.reason === 'not_your_turn') this.rejectNotYourTurn(member);
      return;
    }
    if (intent.type === 'aim') {
      this.queueAim(member, clamp(intent.angle, -HALF_PI, HALF_PI), clamp(intent.power, 0, 1));
    } else if (intent.type === 'selectWeapon') {
      const aim = this.session.activeAim;
      if (aim) this.queueAim(member, aim.angle, aim.power);
    }
  }

  /** Current simulation tick. */
  currentTick(): number {
    return this.session.tick;
  }

  /** Lets clients show the result, then returns the room to the lobby. */
  private scheduleEnd(): void {
    if (this.stopped || this.endTimer !== null) return;
    this.clearSkip();
    this.endTimer = (this.opts.setTimeout ?? setTimeout)(() => {
      this.endTimer = null;
      this.room.endMatch();
    }, this.opts.endHoldMs ?? 30_000);
  }

  /** Stops the session and pending timers. */
  stop(): void {
    this.stopped = true;
    this.hold?.cancel();
    if (this.endTimer !== null) (this.opts.clearTimeout ?? clearTimeout)(this.endTimer as never);
    this.endTimer = null;
    this.session.stop();
    this.clearSkip();
    if (this.aimTimer !== null) (this.opts.clearTimeout ?? clearTimeout)(this.aimTimer as never);
    this.aimTimer = null;
    this.pendingAim = null;
  }

  /** Broadcasts the inventory when it differs from the last one sent. */
  private broadcastInventory(): void {
    const msg = this.session.inventoryMessage();
    // Finishing Scouting Mist changes who may hear the rivals' stock, so it resends too.
    const scouts = [...this.room.members.values()].map((m) => this.isScout(m));
    const key = JSON.stringify([msg, scouts]);
    if (key === this.lastInventory) return;
    this.lastInventory = key;
    this.broadcast(msg);
  }

  private broadcast(msg: ServerMessage): void {
    for (const m of this.room.members.values()) this.deliver(m, msg);
  }

  /** Sends `msg` with everything this member may not see removed. */
  private deliver(member: Member, msg: ServerMessage): void {
    const scout = msg.type === 'inventory' && this.isScout(member);
    member.send(filterMessage(msg, viewerTeams(member), isScreen(member), scout));
  }

  private isScout(member: Member): boolean {
    return this.latest?.type === 'snapshot' && seesRivals(this.latest, viewerTeams(member));
  }

  private rejectNotYourTurn(member: Member): void {
    const t = this.now();
    const last = this.lastReject.get(member.id) ?? Number.NEGATIVE_INFINITY;
    if (t - last < (this.opts.rejectIntervalMs ?? 1000)) return;
    this.lastReject.set(member.id, t);
    member.send({ type: 'error', code: 'not_your_turn', message: 'Not your turn' });
  }

  private queueAim(member: Member, angle: number, power: number): void {
    const snailId = this.session.activeSnailId;
    const weaponId = this.session.activeWeaponId;
    const launch = this.session.activeLaunch;
    if (!snailId || !weaponId || !launch) return;
    const motion = this.session.activeMotion;
    const melee = this.session.activeMelee;
    this.pendingAim = {
      msg: {
        type: 'aimPreview',
        snailId,
        weaponId,
        launch,
        ...(motion ? { motion } : {}),
        ...(melee ? { melee } : {}),
        angle,
        power,
      },
      from: member.id,
    };
    const wait = this.lastAimAt + (this.opts.aimIntervalMs ?? 66) - this.now();
    if (wait <= 0) this.flushAim();
    else if (this.aimTimer === null) {
      this.aimTimer = (this.opts.setTimeout ?? setTimeout)(() => this.flushAim(), wait);
    }
  }

  private flushAim(): void {
    this.aimTimer = null;
    const p = this.pendingAim;
    this.pendingAim = null;
    if (!p || this.stopped) return;
    this.lastAimAt = this.now();
    for (const m of this.room.members.values()) if (m.id !== p.from) m.send(p.msg);
  }
}
