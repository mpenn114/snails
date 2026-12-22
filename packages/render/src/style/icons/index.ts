import { EMOTE_ICONS } from './emotes.js';
import { ITEM_ICONS } from './items.js';
import { TECH_ICONS } from './techs.js';
import { UI_ICONS } from './ui.js';
import { GARDEN_WEAPON_ICONS } from './weapons-garden.js';
import { WEAPON_ICONS } from './weapons.js';

/** Options of {@link iconSvg}. */
export interface IconOptions {
  /** Width and height in CSS px; omitted means the icon fills its container. */
  size?: number;
  /** Accessible name; without one the icon is hidden from assistive technology. */
  title?: string;
  /** Extra class on the `svg` element (it always has `snl-icon`). */
  className?: string;
}

/** Icon namespaces. Weapon and technology ids overlap, so technologies use `tech:`. */
export type IconKind = 'weapon' | 'tech' | 'item' | 'emote' | 'ui';

const SETS: Readonly<Record<IconKind, Readonly<Record<string, string>>>> = {
  weapon: { ...WEAPON_ICONS, ...GARDEN_WEAPON_ICONS },
  item: ITEM_ICONS,
  emote: EMOTE_ICONS,
  tech: TECH_ICONS,
  ui: UI_ICONS,
};

const FALLBACK =
  '<circle cx="24" cy="24" r="18" fill="#9b6bd6" stroke="#2b2438" stroke-width="2.5"/>' +
  '<path d="M18 19c0-8 13-9 13-1 0 5-7 5-7 10" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/>' +
  '<circle cx="24" cy="35" r="2.8" fill="#fff"/>';

const escape = (s: string): string =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);

/**
 * Looks up an icon body. `tech:x`, `ui:x`, `item:x` (crates, barrel, mushroom, mine) pick a set; a content-pack prefix such
 * as `base:x` means a weapon; a bare id is searched in weapons, technologies, items, then UI actions.
 * @returns the SVG inner markup, or null when unknown
 */
function lookup(id: string): string | null {
  const colon = id.indexOf(':');
  const prefix = colon < 0 ? '' : id.slice(0, colon);
  const name = id.slice(colon + 1);
  const kinds: IconKind[] =
    prefix === 'tech' || prefix === 'ui' || prefix === 'item' || prefix === 'emote'
      ? [prefix]
      : prefix
        ? ['weapon']
        : ['weapon', 'tech', 'item', 'ui'];
  for (const k of kinds) {
    const body = Object.hasOwn(SETS[k], name) ? SETS[k][name] : undefined;
    if (body) return body;
  }
  return null;
}

/** Whether there is a drawn icon (not the fallback) for `id`. */
export function hasIcon(id: string): boolean {
  return lookup(id) !== null;
}

/**
 * Inline SVG markup of an icon; unknown ids get a friendly question-mark fallback.
 * @param id weapon id, `tech:<id>`, `item:<name>` or `ui:<name>`
 * @param opts size, accessible title and class
 */
export function iconSvg(id: string, opts: IconOptions = {}): string {
  const dim = opts.size
    ? ` width="${opts.size}" height="${opts.size}"`
    : ' width="100%" height="100%"';
  const cls = opts.className ? ` ${escape(opts.className)}` : '';
  const a11y = opts.title
    ? ` role="img" aria-label="${escape(opts.title)}"`
    : ' aria-hidden="true" focusable="false"';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" class="snl-icon${cls}"${dim}${a11y}>${lookup(id) ?? FALLBACK}</svg>`;
}

/**
 * The icon as a `data:` URL for CSS backgrounds or masks, with `currentColor` replaced.
 * @param id icon id as for {@link iconSvg}
 * @param colour CSS colour used for `currentColor`
 */
export function iconDataUrl(id: string, colour = '#fff8ea'): string {
  const svg = iconSvg(id, { size: 48 }).replaceAll('currentColor', colour);
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
