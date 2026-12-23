import {
  suggestResearch,
  type GameState,
  type Team,
  type TechnologyDefinition,
} from '@snails/core';
import type { ResearchSetting } from '@snails/core';
import type { WireTeamEntry } from '@snails/protocol';
import { iconSvg } from '@snails/render';

/** How long the nudge stays if ignored (ms). */
const SHOW_MS = 12000;

/** Up to three picks for a team that has nothing on the go (empty when there is nothing to say). */
export function nudgePicks(
  setting: ResearchSetting,
  entry: WireTeamEntry | undefined,
  techs: readonly TechnologyDefinition[],
): TechnologyDefinition[] {
  if (setting === 'off' || !entry?.research) return [];
  const byId = new Map(techs.map((t) => [t.id, t]));
  return suggestResearch(
    { research: setting } as GameState,
    { researched: entry.researched ?? [], research: entry.research } as unknown as Team,
    techs,
    { get: (id) => byId.get(id) },
  );
}

/** The nudge card: show it with picks, or hide it. */
export interface Nudge {
  show(picks: readonly TechnologyDefinition[]): void;
  hide(): void;
  dispose(): void;
}

/** A friendly card with one-tap suggested research. */
export function createNudge(parent: HTMLElement, queue: (techId: string) => void): Nudge {
  const el = document.createElement('div');
  el.className = 'rs-nudge';
  el.setAttribute('role', 'status');
  el.hidden = true;
  parent.append(el);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const hide = (): void => {
    clearTimeout(timer);
    el.hidden = true;
  };
  el.addEventListener('click', (e) => {
    const button = (e.target as HTMLElement).closest('button');
    if (!button) return;
    const id = button.dataset['tech'];
    if (id) queue(id);
    hide();
  });
  return {
    show: (picks) => {
      const cards = picks.map((t) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.dataset['tech'] = t.id;
        b.innerHTML = `${iconSvg(t.id)}<span></span>`;
        (b.lastElementChild as HTMLElement).textContent = t.name;
        return b;
      });
      el.innerHTML = `<header>${iconSvg('ui:research')}<b>Suggested research</b><button type="button" aria-label="Not now">\u00d7</button></header><div></div>`;
      el.lastElementChild?.append(...cards);
      el.hidden = false;
      clearTimeout(timer);
      timer = setTimeout(hide, SHOW_MS);
    },
    hide,
    dispose: () => {
      hide();
      el.remove();
    },
  };
}
