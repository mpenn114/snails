import {
  completedEffects,
  type GameState,
  type TechnologyDefinition,
  type TechRegistry,
} from '@snails/core';
import type { ServerMessage, Snapshot, WireEvent, WireTeamEntry } from '@snails/protocol';

/** Event types only the owning team's controllers may see (`researchCompleted` is public). */
export const PRIVATE_EVENT_TYPES: ReadonlySet<string> = new Set([
  'calciumChanged',
  'researchQueued',
  'researchStarted',
  'researchCancelled',
]);

/** The research part of a decoded snapshot: preset plus per-team entries (all private data included). */
export function researchFields(
  state: Pick<GameState, 'research' | 'teams'>,
  techs?: TechRegistry & { list?(): TechnologyDefinition[] },
): Pick<Snapshot, 'research' | 'teams'> {
  if (!state.research || state.research === 'off') return {};
  const teams: WireTeamEntry[] = state.teams.map((t) => ({
    id: t.id,
    researching: t.research?.active != null,
    ...(t.researched.length > 0 ? { researched: [...t.researched] } : {}),
    ...teamFlags(t, techs),
    ...(t.research ? { research: structuredClone(t.research) } : {}),
  }));
  return { research: state.research, teams };
}

function teamFlags(team: GameState['teams'][number], techs?: TechRegistry): { flags?: string[] } {
  const flags = completedEffects(team, techs).flatMap((e) =>
    e.type === 'setFlag' ? [e.flag] : [],
  );
  return flags.length > 0 ? { flags } : {};
}

/** Flags that reveal opponents' research (Scouting Mist, and everything with the Oracle). */
const SEES_RESEARCH = ['seeOpponentResearch', 'seeAll'];
/** Flags that reveal next turn's wind (Weather Vane, Oracle). */
const SEES_NEXT_WIND = ['seeNextWind', 'seeAll'];

function viewerHas(snap: Snapshot, viewerTeams: readonly string[], wanted: string[]): boolean {
  return (snap.teams ?? []).some(
    (t) => viewerTeams.includes(t.id) && (t.flags ?? []).some((f) => wanted.includes(f)),
  );
}

/** Whether one of the viewer's teams has researched a way to see rivals' plans. */
export function seesRivals(snap: Snapshot, viewerTeams: readonly string[]): boolean {
  return viewerHas(snap, viewerTeams, SEES_RESEARCH);
}

/**
 * Removes private research data a viewer may not see. `viewerTeams` is the set of teams the
 * recipient controls: empty for a display, one team for a controller, several for a hot-seat phone.
 * `screen` marks the TV, which shows what every team is researching. `scout` marks a controller
 * whose team has Scouting Mist: only those phones (and the TV) hear rivals' weapon stock.
 */
export function filterMessage(
  msg: ServerMessage,
  viewerTeams: readonly string[],
  screen = false,
  scout = false,
): ServerMessage {
  if (msg.type === 'inventory')
    return screen || scout
      ? msg
      : { ...msg, teams: msg.teams.filter((t) => viewerTeams.includes(t.teamId)) };
  if (msg.type === 'snapshot') return filterSnapshot(msg, viewerTeams, screen);
  if (msg.type === 'eventBatch') {
    if (!msg.events.some(isHiddenFrom(viewerTeams))) return msg;
    return { ...msg, events: msg.events.filter((e) => !isHiddenFrom(viewerTeams)(e)) };
  }
  return msg;
}

/** Strips other teams' `research` objects from a snapshot (the `researching` flag stays). */
export function filterSnapshot(
  snap: Snapshot,
  viewerTeams: readonly string[],
  screen = false,
): Snapshot {
  const { nextWind, ...rest } = snap;
  const out: Snapshot = nextWind && viewerHas(snap, viewerTeams, SEES_NEXT_WIND) ? snap : rest;
  if (!out.teams) return out;
  const scout = seesRivals(snap, viewerTeams);
  return {
    ...out,
    teams: out.teams.map((t) => {
      const active = t.research?.active;
      const current = active ? { techId: active.techId, turnsLeft: active.turnsLeft } : undefined;
      if (!t.research || scout || viewerTeams.includes(t.id))
        return screen && current ? { ...t, current } : t;
      return {
        id: t.id,
        ...(t.researching === undefined ? {} : { researching: t.researching }),
        ...(t.researched === undefined ? {} : { researched: t.researched }),
        ...(t.flags ? { flags: t.flags } : {}),
        ...(screen && current ? { current } : {}),
      };
    }),
  };
}

function isHiddenFrom(viewerTeams: readonly string[]): (e: WireEvent) => boolean {
  return (e) =>
    PRIVATE_EVENT_TYPES.has(e.type) &&
    !viewerTeams.includes((e as unknown as { teamId: string }).teamId);
}
