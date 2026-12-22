import type { MatchStarted } from '../match/match-adapter';
import type { MatchFacts } from './presentation';

/** Names, colours and rules the presentation needs from `matchStarted`. */
export function rosterFacts(m: MatchStarted): MatchFacts {
  return {
    suddenDeathRound: m.settings.suddenDeathRound,
    roster: {
      teams: m.teams.map((t) => ({ id: t.id, name: t.name, colour: t.colour })),
      snails: m.teams.flatMap((t) =>
        t.snails.map((s) => ({ id: s.id, name: s.name, teamId: t.id })),
      ),
    },
  };
}
