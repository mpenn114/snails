import { teamGlyphForColour } from '@snails/render';
import { esc, safeColour } from './text';
import { weaponIcon } from './weapons';

/** Entries shown at once, and how long each stays (ms). */
export const FEED_SIZE = 4;
const FEED_MS = 7000;

/** A named, coloured combatant. */
export interface FeedName {
  name: string;
  colour: string;
}

/** One kill. */
export interface FeedEntry {
  killer: FeedName | null;
  victim: FeedName;
  weaponId: string | null;
  cause: string;
}

const HOW: Readonly<Record<string, string>> = {
  drown: 'drowned',
  void: 'fell off',
  fall: 'splat',
  status: 'wore off',
  area: 'soaked',
};

const tag = (n: FeedName): string =>
  `<span class="tag" style="--tc:${safeColour(n.colour)}">${teamGlyphForColour(n.colour)} ${esc(n.name)}</span>`;

/** Markup of one kill feed row. */
export function feedHtml(e: FeedEntry): string {
  const self = e.killer && e.killer.name === e.victim.name;
  const how = self ? 'self-own' : (HOW[e.cause] ?? '');
  const lead = e.killer && !self ? tag(e.killer) : '';
  return `${lead}${weaponIcon(e.weaponId)}${tag(e.victim)}${how ? `<span class="how">${how}</span>` : ''}`;
}

/** Kill feed under the wind gauge. */
export function mountFeed(root: HTMLElement): { add: (e: FeedEntry) => void; clear: () => void } {
  const el = document.createElement('div');
  el.className = 'feed';
  root.appendChild(el);
  return {
    add: (e) => {
      const row = document.createElement('div');
      row.className = 'entry plate';
      row.innerHTML = feedHtml(e);
      el.appendChild(row);
      while (el.children.length > FEED_SIZE) el.firstElementChild?.remove();
      setTimeout(() => row.classList.add('gone'), FEED_MS);
      setTimeout(() => row.remove(), FEED_MS + 600);
    },
    clear: () => {
      el.innerHTML = '';
    },
  };
}
