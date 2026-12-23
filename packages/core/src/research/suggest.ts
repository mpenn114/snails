import type { TechnologyDefinition } from '../content/types.js';
import type { GameState, Team } from '../state/types.js';
import { canResearch, techCost, type TechRegistry } from './tech-rules.js';

/**
 * What to nudge an idle team towards: nothing while something is active or queued, otherwise up
 * to `count` technologies it can queue and pay for now, cheap and early first, one per branch
 * before a second from any.
 */
export function suggestResearch(
  state: GameState,
  team: Team,
  techs: readonly TechnologyDefinition[],
  registry: TechRegistry,
  count = 3,
): TechnologyDefinition[] {
  const r = team.research;
  if (!r || r.active || r.queue.length > 0) return [];
  const open = techs
    .filter(
      (t) => canResearch(state, team, t, registry).ok && techCost(state, team, t) <= r.calcium,
    )
    .sort(
      (a, b) =>
        a.tier - b.tier ||
        techCost(state, team, a) - techCost(state, team, b) ||
        (a.id < b.id ? -1 : 1),
    );
  const firsts = open.filter((t, i) => open.findIndex((o) => o.branch === t.branch) === i);
  return [...firsts, ...open.filter((t) => !firsts.includes(t))].slice(0, count);
}
