import { canResearch, techCost, techTurns, type GameState, type Team } from '@snails/core';
import type { WireTeamEntry } from '@snails/protocol';
import { technologies } from '@snails/content-base';

const BRANCHES = [
  ['weaponry', 'Weapons'],
  ['shell', 'Shell'],
  ['mobility', 'Mobility'],
  ['utility', 'Utility'],
] as const;

const byId = new Map(technologies.map((t) => [t.id, t]));

const turns = (n: number): string => `${n} turn${n === 1 ? '' : 's'}`;

/**
 * The research tree of the person at the computer, as a panel.
 * @param setting research preset of the match
 * @param entry that team's private snapshot entry
 */
export function researchHtml(setting: 'on' | 'fast', entry: WireTeamEntry | undefined): string {
  const r = entry?.research;
  if (!r) return '<h2>Research</h2><p>Research is not available in this match.</p>';
  const team = { researched: entry.researched ?? [], research: r } as unknown as Team;
  const state = { research: setting } as unknown as GameState;
  const card = (def: (typeof technologies)[number]): string => {
    let cls = 'locked';
    let note = '';
    if (team.researched.includes(def.id)) [cls, note] = ['researched', 'Researched'];
    else if (r.active?.techId === def.id)
      [cls, note] = ['active', `${turns(r.active.turnsLeft)} left`];
    else if (r.queue.includes(def.id)) [cls, note] = ['queued', 'Queued (select to cancel)'];
    else {
      const check = canResearch(state, team, def, { get: (id) => byId.get(id) });
      cls = check.ok ? 'available' : 'locked';
      note = check.ok
        ? `${techCost(state, team, def)} calcium, ${turns(techTurns(state, def))}`
        : check.message;
    }
    return `<button type="button" class="s-btn lh-tech ${cls}" data-tech="${def.id}" data-state="${cls}" title="${def.description}"><b>${def.name}</b><small>${note}</small></button>`;
  };
  const columns = BRANCHES.map(([id, label]) => {
    const cards = technologies
      .filter((t) => t.branch === id)
      .sort((a, b) => a.tier - b.tier)
      .map(card)
      .join('');
    return `<div><h4>${label}</h4>${cards}</div>`;
  }).join('');
  return `<h2>Research &middot; ${r.calcium} calcium</h2><div class="lh-research">${columns}</div>
    <button type="button" class="s-btn primary" data-act="close">Done (Tab)</button>`;
}
