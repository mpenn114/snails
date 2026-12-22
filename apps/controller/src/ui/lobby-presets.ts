import { MATCH_PRESETS, MatchSettings, applyPreset, matchingPreset } from '@snails/protocol';
import { MAP_CARDS, mapArtSvg } from '@snails/render';

/** Markup of the host's quick choices: game-style presets and map cards. */
export const QUICK_PICKS_HTML = `<section class="m-card quick" hidden><h2>Game style</h2>
  <div class="presets">${MATCH_PRESETS.map(
    (p) =>
      `<button type="button" class="preset" data-preset="${p.id}"><b>${p.name}</b><small>${p.blurb}</small></button>`,
  ).join('')}</div>
  <h2 class="map-h">Map</h2>
  <div class="maps">${MAP_CARDS.map(
    (m) =>
      `<button type="button" class="mapcard" data-map="${m.id}">${mapArtSvg(m.id)}<b>${m.name}</b><small>${m.blurb}</small></button>`,
  ).join('')}</div></section>`;

/** Highlights the preset and map the settings currently match. */
export function paintQuickPicks(el: ParentNode, s: MatchSettings): void {
  const preset = matchingPreset(s)?.id;
  for (const b of el.querySelectorAll<HTMLElement>('.preset'))
    b.classList.toggle('on', b.dataset['preset'] === preset);
  for (const b of el.querySelectorAll<HTMLElement>('.mapcard'))
    b.classList.toggle('on', b.dataset['map'] === s.mapStyle && !s.demo);
}

/**
 * The settings after tapping a preset or map card, or undefined for other elements.
 * @param target the tapped button
 * @param current settings shown by the form
 */
export function quickPick(target: HTMLElement, current: MatchSettings): MatchSettings | undefined {
  const { preset, map } = target.dataset;
  const found = MATCH_PRESETS.find((p) => p.id === preset);
  if (found) return applyPreset(current, found);
  if (map) return MatchSettings.parse({ ...current, mapStyle: map, demo: false });
  return undefined;
}
