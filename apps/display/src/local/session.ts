import type { CpuDifficulty, CpuPersonality, MatchSettings, ServerMessage } from '@snails/protocol';
import { joinLocalPlayer, type LocalPlayer } from './player-client';

/** A CPU opponent chosen on the setup screen. */
export interface CpuChoice {
  personality: CpuPersonality;
  difficulty: CpuDifficulty;
}

/** A solo / hot-seat match as configured on the setup screen. */
export interface SoloConfig {
  /** One entry per person at this computer (their team name). */
  humans: string[];
  /** Hat per person (same order); null or missing is a mix. */
  hats?: (string | null)[];
  cpus: CpuChoice[];
  settings: MatchSettings;
}

/** The connections of a running solo session; the first is the room host. */
export interface SoloSession {
  players: LocalPlayer[];
  /** The first `matchStarted` (later ones arrive on the host connection). */
  match: Extract<ServerMessage, { type: 'matchStarted' }>;
  /** Team id per local player id. */
  teams: ReadonlyMap<string, string>;
  /** Leaves the match and the room. */
  quit(): void;
}

/** Makes `host` the only CPU author: removes leftovers and adds the chosen opponents. */
async function seatCpus(host: LocalPlayer, cpus: readonly CpuChoice[]): Promise<void> {
  const state = await host.next('lobbyState');
  for (const p of state.players)
    if (p.cpu) host.send({ type: 'removeCpu', teamId: p.teamId ?? p.id });
  for (const c of cpus) host.send({ type: 'addCpu', ...c });
}

/**
 * Joins the room once per person, seats the CPUs and starts the match through the ordinary
 * protocol, so the rules are exactly those of a phone-hosted game.
 * @param url websocket URL
 * @param roomCode the TV's room
 * @param config what to play
 * @throws Error when phones already host the room or the server refuses a step
 */
export async function startSolo(
  url: string,
  roomCode: string,
  config: SoloConfig,
): Promise<SoloSession> {
  const players: LocalPlayer[] = [];
  const quit = (): void => {
    players[0]?.send({ type: 'toLobby' });
    for (const p of players) p.leave();
    players.length = 0;
  };
  try {
    for (const [i, name] of config.humans.entries()) {
      const p = await joinLocalPlayer(url, roomCode, name);
      players.push(p);
      p.send({ type: 'setTeamName', name });
      p.send({ type: 'setHat', hat: config.hats?.[i] ?? null });
    }
    const host = players[0];
    if (!host) throw new Error('Add at least one player');
    const state = await host.next('lobbyState');
    if (state.hostId !== host.id)
      throw new Error('A phone is already hosting this room: start the match from that phone.');
    await seatCpus(host, config.cpus);
    const settings: MatchSettings = { ...config.settings, controlMode: 'perPlayer' };
    host.send({ type: 'setSettings', settings });
    for (const p of players) p.send({ type: 'setReady', ready: true });
    const ready = await host.next('lobbyState', (s) =>
      s.players.every((x) => x.ready || x.role !== 'controller'),
    );
    const teams = new Map(ready.players.flatMap((p) => (p.teamId ? [[p.id, p.teamId]] : [])));
    const started = host.next('matchStarted');
    host.send({ type: 'startMatch', settings });
    return { players, match: await started, teams, quit };
  } catch (e) {
    quit();
    throw e;
  }
}

/**
 * Joins the room as the one player of a solo trial and starts it.
 * @param url websocket URL
 * @param roomCode the TV's room
 * @param trialId trial id, or `daily`
 * @throws Error when phones already host the room or the server refuses
 */
export async function startTrialSession(
  url: string,
  roomCode: string,
  trialId: string,
): Promise<SoloSession> {
  const host = await joinLocalPlayer(url, roomCode, 'You');
  const quit = (): void => {
    host.send({ type: 'toLobby' });
    host.leave();
  };
  try {
    const state = await host.next('lobbyState');
    if (state.hostId !== host.id)
      throw new Error('A phone is already hosting this room. Close it to play trials here.');
    const started = host.next('matchStarted');
    host.send({ type: 'startTrial', trialId });
    return { players: [host], match: await started, teams: new Map([[host.id, 'you']]), quit };
  } catch (e) {
    quit();
    throw e;
  }
}
