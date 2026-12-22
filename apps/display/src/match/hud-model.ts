import type { GameSnapshot } from '@snails/core';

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
}

/** Public research state of one team. */
export interface TeamResearchInfo {
  id: string;
  researching?: boolean | undefined;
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
  /** The team that plays after this one, or null. */
  next?: { name: string; colour: string } | null;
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

/** The next team in turn order that still has a snail alive (null if there is no other). */
function nextTeam(s: GameSnapshot): { name: string; colour: string } | null {
  const at = s.teams.findIndex((t) => t.id === s.turn.activeTeamId);
  if (at < 0) return null;
  for (let i = 1; i < s.teams.length; i++) {
    const t = s.teams[(at + i) % s.teams.length]!;
    if (t.snails.some((n) => n.alive)) return { name: t.name, colour: t.colour };
  }
  return null;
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
    next: nextTeam(s),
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
