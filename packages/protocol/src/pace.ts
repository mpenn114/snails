import { paceForTeams } from '@snails/core';
import type { LobbyPlayer } from './server.js';
import type { MatchSettings } from './common.js';

/** Teams the lobby's players and CPUs would field. */
export function lobbyTeamCount(
  players: readonly Pick<LobbyPlayer, 'teamId' | 'teamIds'>[],
): number {
  return new Set(
    players.flatMap((p) => (p.teamIds.length > 0 ? p.teamIds : [p.teamId ?? []].flat())),
  ).size;
}

/** The turn time and sudden death round the match will really use with this roster. */
export function lobbyPace(
  settings: MatchSettings,
  players: Parameters<typeof lobbyTeamCount>[0],
): MatchSettings & { teams: number } {
  const teams = lobbyTeamCount(players);
  return { ...paceForTeams(settings, teams), teams };
}
