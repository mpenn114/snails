import { resolveTrial } from '../game/trial-run.js';
import type { TrialDefinition } from '@snails/core';
import {
  MAX_SNAIL_NAMES,
  MatchSettings,
  SNAIL_NAME_POOL,
  TEAM_NAME_POOL,
  nameOr,
  pickNames,
  sanitiseName,
  type MatchSettingsInput,
} from '@snails/protocol';
import { startBlocker } from './start-rules.js';
import {
  MAX_TEAMS,
  cpuLobbyPlayer,
  cpuName,
  freeColour,
  freeTeamSlot,
  nextCpuId,
  type CpuTeam,
} from './cpu-teams.js';
import type { IntentMessage, SocialMessage } from '../net/connection.js';
import type {
  CpuDifficulty,
  CpuPersonality,
  ErrorCode,
  LobbyPlayer,
  Role,
  ServerMessage,
} from '@snails/protocol';

/** Delivers one server message to a client (transport-agnostic). */
export type SendFn = (message: ServerMessage) => void;

/** A lobby message from a controller, already validated by `@snails/protocol`. */
export type LobbyAction =
  | { type: 'setTeam'; teamId: string }
  | { type: 'toggleTeam'; teamId: string }
  | { type: 'setColour'; colour: string }
  | { type: 'setTeamName'; name: string }
  | { type: 'setHat'; hat: string | null }
  | { type: 'setSnailNames'; names: string[] }
  | { type: 'setReady'; ready: boolean }
  | { type: 'setSettings'; settings: MatchSettingsInput }
  | { type: 'addCpu'; difficulty: CpuDifficulty; personality: CpuPersonality }
  | { type: 'removeCpu'; teamId: string }
  | { type: 'startMatch'; settings: MatchSettingsInput }
  | { type: 'rematch'; newMap: boolean }
  | { type: 'toLobby' }
  | { type: 'leaveRoom' }
  | { type: 'startTrial'; trialId: string };

/** One connected participant, stored by session token. */
export interface Member {
  id: string;
  /** Secret, random token (the key under which the member is stored). */
  token: string;
  name: string;
  role: Role;
  /** Primary team (first of `teamIds`), or null. */
  teamId: string | null;
  /** Every team this phone controls: one in `perPlayer`, possibly several in `hotSeat`. */
  teamIds: string[];
  colour: string | null;
  /** Team name (cleaned, at most 16 characters); the first team of a phone uses it as is. */
  teamName?: string;
  /** Chosen team hat; undefined means a mix. */
  hat?: string;
  /** Snail names in order (always {@link MAX_SNAIL_NAMES} entries; a match uses the first N). */
  snailNames?: string[];
  ready: boolean;
  /** False while the socket is gone but the slot is held for a reconnect. */
  connected: boolean;
  send: SendFn;
  /** Closes the current socket; called when a newer connection takes over the slot. */
  detach?: () => void;
}

/** Called when the host starts a match, with validated settings and the roster. */
export type MatchStartHook = (settings: MatchSettings, members: readonly Member[]) => void;

/** Called when the host starts a solo trial. */
export type TrialStartHook = (
  def: TrialDefinition,
  settings: MatchSettings,
  members: readonly Member[],
) => void;

/** A running match attached to a room (implemented by the match runner). */
export interface ActiveMatch {
  /** Sends `matchStarted`, a fresh snapshot and the current turn state to a (re)joining member. */
  catchUp(member: Member): void;
  /** Called when a member connects or disconnects (turn-skip policy). */
  membersChanged(): void;
  /** Handles a gameplay intent from a member. */
  intent(member: Member, intent: IntentMessage): void;
  /** A member's screen finished loading the match. */
  loaded?(member: Member): void;
  /** Handles an emote or prediction from a member. */
  social?(member: Member, msg: SocialMessage): void;
  /** Current simulation tick (latency instrumentation). */
  currentTick?(): number;
  /** Stops timers and the simulation. */
  stop(): void;
}

/** Default match settings for a fresh lobby. */
export const DEFAULT_SETTINGS: MatchSettings = MatchSettings.parse({});

type Failure = [ErrorCode, string] | undefined;

/**
 * One lobby/match room. Members are keyed by session token so a later reconnect can find them.
 * Colours are unique per player (case-insensitive) within the room.
 */
export class Room {
  /** Members by session token, in join order. */
  readonly members = new Map<string, Member>();
  hostId: string | null = null;
  /** CPU teams added by the host; they have no phone and count as ready. */
  cpuTeams: CpuTeam[] = [];
  settings: MatchSettings = { ...DEFAULT_SETTINGS };
  phase: 'lobby' | 'playing' = 'lobby';
  /** Plug-in point for the game session; no-op by default. */
  onMatchStart: MatchStartHook = () => {};
  /** Like {@link onMatchStart}, for a solo trial. */
  onTrialStart: TrialStartHook = () => {};
  /** The solo trial being played, or null in the lobby and in versus matches. */
  private trial: TrialDefinition | null = null;
  /** Called whenever the lobby settings change (host edit or match start); used to remember them. */
  onSettingsChange: (settings: MatchSettings) => void = () => {};
  /** The running match while `phase === 'playing'`. */
  match: ActiveMatch | null = null;
  /** Optional hook called when a match ends (latency summary). */
  onMatchEnd?: () => void;
  /** Randomness for default names (tests inject a seeded source). */
  random: () => number = Math.random;

  constructor(readonly code: string) {}

  /** Adds a member and (re)computes the host. Does not broadcast. */
  add(member: Member): void {
    this.members.set(member.token, member);
    this.assignHost();
  }

  /** Removes a member by token, reassigns the host, and broadcasts. */
  remove(token: string): void {
    if (!this.members.delete(token)) return;
    this.assignHost();
    if (this.phase === 'playing' && this.controllerCount() === 0) this.endMatch();
    else this.broadcastLobby();
  }

  /** Marks a member as disconnected (slot kept) and tells everyone. */
  markDisconnected(member: Member): void {
    if (!member.connected) return;
    member.connected = false;
    this.broadcastLobby();
    this.match?.membersChanged();
  }

  /** Re-attaches a member to a new transport and tells everyone. */
  markConnected(member: Member): void {
    member.connected = true;
    this.broadcastLobby();
    this.match?.membersChanged();
  }

  /** Passes on that a member (TV or phone) has loaded the running match. */
  handleLoaded(member: Member): void {
    this.match?.loaded?.(member);
  }

  /** Routes an emote or prediction; only a running match takes them, and only from phones. */
  handleSocial(member: Member, msg: SocialMessage): void {
    if (member.role === 'controller') this.match?.social?.(member, msg);
  }

  /** Routes an intent: displays may never send one; otherwise the running match decides. */
  handleIntent(member: Member, intent: IntentMessage): void {
    if (member.role !== 'controller') {
      member.send({ type: 'error', code: 'bad_message', message: 'Displays cannot send intents' });
    } else if (this.match) this.match.intent(member, intent);
  }

  /** Host is the first controller in join order; null if there is none. */
  private assignHost(): void {
    const all = [...this.members.values()];
    if (all.some((m) => m.id === this.hostId)) return;
    this.hostId = all.find((m) => m.role === 'controller')?.id ?? null;
  }

  /** Number of controllers. */
  controllerCount(): number {
    return [...this.members.values()].filter((m) => m.role === 'controller').length;
  }

  /** Builds the current lobby snapshot message. */
  lobbyState(): ServerMessage {
    const players: LobbyPlayer[] = [...this.members.values()].map((m) => ({
      id: m.id,
      name: m.name,
      role: m.role,
      teamId: m.teamId,
      teamIds: [...m.teamIds],
      colour: m.colour,
      ...(m.teamName ? { teamName: m.teamName } : {}),
      ...(m.hat ? { hat: m.hat } : {}),
      ...(m.snailNames ? { snailNames: [...m.snailNames] } : {}),
      ready: m.ready,
      connected: m.connected,
    }));
    players.push(...this.cpuTeams.map(cpuLobbyPlayer));
    return {
      type: 'lobbyState',
      roomCode: this.code,
      hostId: this.hostId,
      phase: this.phase === 'playing' ? 'match' : 'lobby',
      players,
      settings: this.settings,
    };
  }

  /** Sends `lobbyState` to every client in the room. */
  broadcastLobby(): void {
    const msg = this.lobbyState();
    for (const m of this.members.values()) m.send(msg);
  }

  /** Returns the match to the lobby (ready flags cleared) and broadcasts. */
  endMatch(): void {
    this.match?.stop();
    this.match = null;
    this.onMatchEnd?.();
    this.phase = 'lobby';
    this.trial = null;
    for (const m of this.members.values()) m.ready = false;
    this.broadcastLobby();
  }

  /** Applies a lobby action from `member`; errors go back to that member only. */
  handleLobbyAction(member: Member, action: LobbyAction): void {
    if (action.type === 'leaveRoom') return this.remove(member.token);
    if (action.type === 'startTrial') {
      const failed = this.startTrial(member, action.trialId);
      if (failed) member.send({ type: 'error', code: failed[0], message: failed[1] });
      return;
    }
    if (action.type === 'rematch' || action.type === 'toLobby') {
      const failed = this.afterMatch(member, action);
      if (failed) member.send({ type: 'error', code: failed[0], message: failed[1] });
      return;
    }
    const err = this.apply(member, action);
    if (err) member.send({ type: 'error', code: err[0], message: err[1] });
    else this.broadcastLobby();
  }

  /**
   * Rematch and back-to-lobby: allowed for the host phone and for the TV (a display), so a
   * one-tap rematch works on the big screen. Broadcasts on success.
   */
  private afterMatch(
    member: Member,
    action: { type: 'rematch'; newMap: boolean } | { type: 'toLobby' },
  ): Failure {
    if (member.role !== 'display' && member.id !== this.hostId)
      return ['not_host', 'Only the host can do that'];
    if (this.phase !== 'playing') return ['bad_message', 'No match to leave'];
    if (action.type === 'toLobby') {
      this.endMatch();
      return undefined;
    }
    if (this.trial) return this.runTrial(this.trial);
    this.match?.stop();
    this.match = null;
    this.onMatchEnd?.();
    if (action.newMap) this.settings = { ...this.settings, seed: this.freshSeed() };
    this.onSettingsChange(this.settings);
    this.broadcastLobby();
    this.onMatchStart(this.settings, [...this.members.values()]);
    return undefined;
  }

  /** The host starts a trial from the lobby, or swaps to another from a running one. */
  private startTrial(member: Member, id: string): Failure {
    if (member.id !== this.hostId) return ['not_host', 'Only the host can start'];
    if (this.phase === 'playing' && !this.trial)
      return ['match_in_progress', 'Match already started'];
    const def = resolveTrial(id);
    if (!def) return ['bad_message', 'No such trial'];
    this.runTrial(def);
    return undefined;
  }

  private runTrial(def: TrialDefinition): undefined {
    this.match?.stop();
    this.trial = def;
    this.phase = 'playing';
    this.broadcastLobby();
    const settings = MatchSettings.parse({
      ...this.settings,
      turnTimeSeconds: 60,
      research: 'off',
      crates: 'off',
      controlMode: 'perPlayer',
      demo: false,
    });
    this.onTrialStart(def, settings, [...this.members.values()]);
  }

  private freshSeed(): number {
    return Math.floor(this.random() * 0x100000000) >>> 0;
  }

  private apply(member: Member, action: LobbyAction): Failure {
    if (member.role !== 'controller') return ['bad_message', 'Only controllers use the lobby'];
    if (action.type === 'startMatch') return this.start(member, action.settings);
    if (this.phase !== 'lobby') return ['not_in_lobby', 'Match already started'];
    switch (action.type) {
      case 'rematch':
      case 'toLobby':
      case 'leaveRoom':
      case 'startTrial':
        return undefined;
      case 'setTeam':
        member.teamIds = [action.teamId];
        member.teamId = action.teamId;
        return undefined;
      case 'toggleTeam':
        member.teamIds = member.teamIds.includes(action.teamId)
          ? member.teamIds.filter((t) => t !== action.teamId)
          : [...member.teamIds, action.teamId];
        member.teamId = member.teamIds[0] ?? null;
        if (member.teamIds.length === 0) member.ready = false;
        return undefined;
      case 'setColour':
        return this.setColour(member, action.colour);
      case 'setTeamName':
        member.teamName = nameOr(action.name, this.defaultTeamName());
        return undefined;
      case 'setHat':
        if (action.hat) member.hat = action.hat;
        else delete member.hat;
        return undefined;
      case 'setSnailNames':
        this.setSnailNames(member, action.names);
        return undefined;
      case 'setSettings':
        return this.setSettings(member, action.settings);
      case 'addCpu':
        return this.addCpu(member, action);
      case 'removeCpu':
        return this.removeCpu(member, action.teamId);
      case 'setReady':
        if (action.ready && member.teamIds.length === 0) return ['not_ready', 'Pick a team first'];
        member.ready = action.ready;
        return undefined;
    }
  }

  /** A default team name nobody in the room uses yet. */
  defaultTeamName(): string {
    const taken = new Set<string>(this.cpuTeams.map((c) => c.name));
    for (const m of this.members.values()) if (m.teamName) taken.add(m.teamName);
    return pickNames(TEAM_NAME_POOL, 1, taken, this.random)[0] ?? 'Snail Squad';
  }

  /** Stores cleaned snail names; blank or missing entries get fresh defaults. */
  private setSnailNames(member: Member, names: readonly string[]): void {
    const cleaned = Array.from({ length: MAX_SNAIL_NAMES }, (_, i) => sanitiseName(names[i] ?? ''));
    const kept = new Set(cleaned.filter(Boolean));
    const fresh = pickNames(SNAIL_NAME_POOL, cleaned.filter((n) => !n).length, kept, this.random);
    member.snailNames = cleaned.map((n) => n || (fresh.shift() as string));
  }

  /** Free team slot, default names and unused colour for a newly joined phone; false if no slot. */
  autoAssign(member: Member): boolean {
    const ids = this.teamIdSet();
    const slot = ids.size < MAX_TEAMS ? freeTeamSlot(ids) : undefined;
    if (!slot) return false;
    member.teamIds = [slot];
    member.teamId = slot;
    member.teamName = this.defaultTeamName();
    this.setSnailNames(member, []);
    const claimed = new Set<string>(this.cpuTeams.map((c) => c.colour.toLowerCase()));
    for (const m of this.members.values()) if (m.colour) claimed.add(m.colour.toLowerCase());
    member.colour = freeColour(claimed, this.members.size);
    return true;
  }

  private setColour(member: Member, colour: string): Failure {
    const wanted = colour.toLowerCase();
    const taken =
      this.cpuTeams.some((c) => c.colour.toLowerCase() === wanted) ||
      [...this.members.values()].some((m) => m !== member && m.colour?.toLowerCase() === wanted);
    if (taken) return ['invalid_settings', 'Colour already taken'];
    member.colour = colour;
    return undefined;
  }

  /** Host edits the settings in the lobby; everyone (the display especially) sees them. */
  private setSettings(member: Member, raw: MatchSettingsInput): Failure {
    if (member.id !== this.hostId) return ['not_host', 'Only the host can change settings'];
    const parsed = MatchSettings.safeParse(raw);
    if (!parsed.success) return ['invalid_settings', 'Invalid match settings'];
    this.settings = parsed.data;
    this.onSettingsChange(parsed.data);
    return undefined;
  }

  /** Ids of every team in the lobby (phones' teams and CPU teams). */
  teamIdSet(): Set<string> {
    const ids = new Set<string>(this.cpuTeams.map((c) => c.id));
    for (const m of this.members.values()) for (const t of m.teamIds) ids.add(t);
    return ids;
  }

  /** Host adds a CPU team with the next free id and colour. */
  private addCpu(
    member: Member,
    a: { difficulty: CpuDifficulty; personality: CpuPersonality },
  ): Failure {
    if (member.id !== this.hostId) return ['not_host', 'Only the host can add a CPU'];
    const ids = this.teamIdSet();
    if (ids.size >= MAX_TEAMS) return ['teams_full', 'No room for another team'];
    const claimed = new Set<string>(this.cpuTeams.map((c) => c.colour.toLowerCase()));
    for (const m of this.members.values()) if (m.colour) claimed.add(m.colour.toLowerCase());
    this.cpuTeams.push({
      id: nextCpuId(ids),
      name: cpuName(a, this.cpuTeams),
      colour: freeColour(claimed, this.cpuTeams.length),
      difficulty: a.difficulty,
      personality: a.personality,
    });
    return undefined;
  }

  /** Host removes a CPU team. */
  private removeCpu(member: Member, teamId: string): Failure {
    if (member.id !== this.hostId) return ['not_host', 'Only the host can remove a CPU'];
    if (!this.cpuTeams.some((c) => c.id === teamId)) return ['bad_message', 'No such CPU team'];
    this.cpuTeams = this.cpuTeams.filter((c) => c.id !== teamId);
    return undefined;
  }

  private start(member: Member, raw: MatchSettingsInput): Failure {
    if (member.id !== this.hostId) return ['not_host', 'Only the host can start'];
    if (this.phase !== 'lobby') return ['match_in_progress', 'Match already started'];
    const parsed = MatchSettings.safeParse(raw);
    if (!parsed.success) return ['invalid_settings', 'Invalid match settings'];
    const players = [...this.members.values()].filter((m) => m.role === 'controller');
    const cpuPlayers = this.cpuTeams.map((c) => ({ ready: true, teamIds: [c.id] }));
    const blocked = startBlocker([...players, ...cpuPlayers], parsed.data.controlMode);
    if (blocked) return ['not_ready', blocked];
    this.settings = parsed.data;
    this.onSettingsChange(parsed.data);
    this.trial = null;
    this.phase = 'playing';
    this.broadcastLobby();
    this.onMatchStart(parsed.data, [...this.members.values()]);
    return undefined;
  }
}

/** Re-exported for callers that only need the role type. */
export type { Role };
