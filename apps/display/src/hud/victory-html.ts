import { teamGlyphForColour } from '@snails/render';
import type { Award } from './awards';
import type { SnailStats } from './tracker-types';
import { esc, safeColour } from './text';

/** The winning team, or null for a draw. */
export interface Winner {
  name: string | null;
  colour: string | null;
  reason?: 'research' | 'hill';
}

const SUFFIX = { research: 'Winner of the research race', hill: 'King of the hill' } as const;

/** One winning snail for the roll call. */
export interface RollSnail {
  name: string;
  alive: boolean;
}

/** Title card markup. */
export function titleHtml(winner: Winner, roll: readonly RollSnail[]): string {
  const name = winner.name ?? 'Draw!';
  const sub = winner.reason
    ? SUFFIX[winner.reason]
    : winner.name
      ? 'Last shells standing'
      : 'Nobody wins. The garden is very quiet.';
  const snails = roll
    .map(
      (s, i) =>
        `<span class="plate${s.alive ? '' : ' fallen'}" style="--tc:${safeColour(winner.colour)};animation-delay:${1 + i * 0.12}s">${esc(s.name)}</span>`,
    )
    .join('');
  const size = Math.min(9, 112 / Math.max(10, name.length));
  // Team names can be singular or plural, so the headline never needs a verb to agree with them.
  return (
    `<div class="title"><span class="kicker">${winner.name ? 'Victory for' : 'Game over'}</span><br>` +
    `<span class="winner display" style="font-size:${size.toFixed(1)}vw">${esc(name)}</span><br>` +
    `<span class="sub display">${sub}</span></div><div class="roll">${snails}</div>`
  );
}

const CROWN =
  '<svg class="crown" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' +
  '<path d="M2 7l5 4 5-8 5 8 5-4-2 12H4zM4 21h16v1.6H4z"/></svg>';

/** Colour of a team id. */
export type ColourOf = (teamId: string) => string;

/** Awards screen markup. */
export function awardsHtml(
  mvp: SnailStats | null,
  awards: readonly Award[],
  colourOf: ColourOf,
): string {
  const head = mvp
    ? `<div class="mvp plate" style="--tc:${safeColour(colourOf(mvp.teamId))}">${CROWN}<div><small>MOST VALUABLE SNAIL</small>` +
      `<b class="display">${teamGlyphForColour(colourOf(mvp.teamId))} ${esc(mvp.name)}</b><em>${Math.round(mvp.damageDealt)} damage \u2022 ` +
      `${mvp.kills} ${mvp.kills === 1 ? 'kill' : 'kills'} \u2022 ${mvp.distance.toFixed(0)} m crawled</em></div></div>`
    : '';
  const cards = awards
    .map((a, i) => {
      const colour = safeColour(colourOf(a.teamId));
      return (
        `<div class="award plate" style="--tc:${colour};animation-delay:${0.45 + i * 0.18}s"><h3>${esc(a.title)}</h3>` +
        `<span class="val display">${esc(a.value)}</span><div class="who"><i>${teamGlyphForColour(colour)}</i>${esc(a.name)}</div>` +
        `<p>${esc(a.blurb)}</p></div>`
      );
    })
    .join('');
  return (
    `<div class="awards"><h2 class="display">The Slime Awards</h2>${head}<div class="grid">${cards}</div>` +
    `<div class="hint">PRESS SPACE TO RETURN TO THE LOBBY</div></div>`
  );
}
