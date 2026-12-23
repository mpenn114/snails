import { peekNextActive, type GameSnapshot } from '@snails/core';

/** One team's health bar. */
export interface TeamBar {
  teamId: string;
  name: string;
  colour: string;
  /** Total health of living snails. */
  health: number;
  /** Total max health (bar denominator). */
  maxHealth: number;
  /** 0..1 fill. */
  fraction: number;
  active: boolean;
  /** King of the Hill score, or null in other modes. */
  score: number | null;
  /** Score needed to win (King of the Hill), or null. */
  target: number | null;
  /** Living and starting snails, for the pips. */
  alive: number;
  total: number;
  /** Completed technologies, and whether research is running. */
  techs: number;
  researching: boolean;
  /** The tech in progress. */
  current?: { techId: string; turnsLeft: number };
}

/** The snail that plays next. */
export interface NextUp {
  name: string;
  team: string;
  colour: string;
}

/** Public research state of one team. */
export interface TeamResearchInfo {
  id: string;
  researching?: boolean | undefined;
  current?: { techId: string; turnsLeft: number } | undefined;
  researched?: readonly string[] | undefined;
}

/** Everything the HUD shows. */
export interface HudModel {
  /** Name of the team whose turn it is, or null. */
  turnTeam: string | null;
  turnColour: string | null;
  /** Active snail name, or null. */
  turnSnail: string | null;
  turnSnailId: string | null;
  /** Round number from 1 (a round is one turn per team). */
  round: number;
  wind: { strength: number; direction: number };
  /** Full length of the current turn in seconds (0 when unknown). */
  turnSeconds: number;
  /** Whole seconds left in the turn. */
  timerSeconds: number;
  bars: TeamBar[];
  /** Set once the match ended: winning team (`name` null for a draw). */
  winner: { name: string | null; colour: string | null; reason?: 'research' | 'hill' } | null;
  /** Who plays after this turn, or null. */
  next?: NextUp | null;
  /** Standing announcement (sudden death is on), or null. */
  notice: string | null;
}

/** An empty HUD. */
export const EMPTY_HUD: HudModel = {
  turnTeam: null,
  turnColour: null,
  turnSnail: null,
  turnSnailId: null,
  round: 1,
  wind: { strength: 0, direction: 0 },
  turnSeconds: 0,
  timerSeconds: 0,
  bars: [],
  winner: null,
  notice: null,
};

/** The snail due to act after this turn, by core's rotation (null if it is the same one). */
function nextUp(s: GameSnapshot): NextUp | null {
  const next = peekNextActive(s);
  if (!next || next.snailId === s.turn.activeSnailId) return null;
  const team = s.teams.find((t) => t.id === next.teamId);
  const snail = team?.snails.find((n) => n.id === next.snailId);
  return team && snail ? { name: snail.name, team: team.name, colour: team.colour } : null;
}

/** Builds the HUD model from a renderable snapshot; `timerMs` overrides the snapshot clock. */
export function hudFromSnapshot(
  s: GameSnapshot,
  timerMs: number | null,
  winner: HudModel['winner'],
  notice: string | null = null,
  extra: { research?: readonly TeamResearchInfo[] | undefined; turnMs?: number } = {},
): HudModel {
  const activeTeam = s.teams.find((t) => t.id === s.turn.activeTeamId);
  const activeSnail = activeTeam?.snails.find((n) => n.id === s.turn.activeSnailId);
  const bars = s.teams.map((t): TeamBar => {
    const health = t.snails.reduce((a, n) => a + (n.alive ? Math.max(0, n.health) : 0), 0);
    const maxHealth = t.snails.reduce((a, n) => a + n.maxHealth, 0);
    const research = extra.research?.find((r) => r.id === t.id);
    return {
      teamId: t.id,
      alive: t.snails.filter((n) => n.alive).length,
      total: t.snails.length,
      techs: research?.researched?.length ?? 0,
      researching: research?.researching === true,
      ...(research?.current ? { current: research.current } : {}),
      name: t.name,
      colour: t.colour,
      health,
      maxHealth,
      fraction: maxHealth > 0 ? Math.min(1, health / maxHealth) : 0,
      active: t.id === s.turn.activeTeamId,
      score: s.hill ? (s.hill.scores[t.id] ?? 0) : null,
      target: s.hill ? s.hill.target : null,
    };
  });
  return {
    turnTeam: activeTeam?.name ?? null,
    turnColour: activeTeam?.colour ?? null,
    turnSnail: activeSnail?.name ?? null,
    turnSnailId: activeSnail?.id ?? null,
    next: nextUp(s),
    round: Math.floor(Math.max(0, s.turn.turnNumber - 1) / Math.max(1, s.teams.length)) + 1,
    wind: { strength: s.wind.strength, direction: s.wind.direction },
    turnSeconds: Math.round((extra.turnMs ?? 0) / 1000),
    timerSeconds: Math.max(0, Math.ceil((timerMs ?? s.turn.timeRemaining * 1000) / 1000)),
    bars,
    winner,
    notice,
  };
}

/** Announcement text for a `suddenDeathStarted` event. */
export function suddenDeathNotice(kind: 'water' | 'drain' | 'both'): string {
  const what = {
    water: 'The water is rising!',
    drain: 'Health is draining!',
    both: 'The water is rising and health is draining!',
  };
  return `Sudden death! ${what[kind]}`;
}
