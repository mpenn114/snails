import { weapons } from '@snails/content-base';

const PATHS: Readonly<Record<string, string>> = {
  'pebble-toss': '<circle cx="13" cy="12" r="8"/><path d="M3 20h5M2 15h4" />',
  'salt-shaker':
    '<path d="M7 9h10l1 12H6z"/><path d="M8 9a4 4 0 0 1 8 0M10 4h.1M14 3h.1M12 6h.1"/>',
  'slime-grenade': '<circle cx="11" cy="14" r="7"/><path d="M14 8l3-3M18 6l2-2M15 3l3 3"/>',
  'pebble-roller':
    '<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 0 0 18M7 8l3 2M15 16l3 1"/>',
  'radula-missile':
    '<path d="M14 3c5 1 7 3 7 3s-1 6-6 11l-8-8c3-4 5-5 7-6zM7 13l-4 2 4 2 2 4 2-4"/>',
  'shell-drill': '<path d="M12 22L6 9h12zM8 9V4h8v5M9 14l6-2M10 18l4-1.5"/>',
  'shell-bash':
    '<circle cx="14" cy="13" r="7"/><path d="M14 13a3 3 0 1 1 3-3M2 8l5 2M2 16l5-2M3 12h4"/>',
  'slime-rope': '<path d="M4 20c4-2 2-8 7-9s3-6 9-7M17 3l4 1-1 4"/>',
  'dew-bomb': '<path d="M12 3s7 8 7 12a7 7 0 1 1-14 0c0-4 7-12 7-12z"/>',
  'spore-cloud':
    '<path d="M7 17a4 4 0 0 1 0-8 5 5 0 0 1 10 0 4 4 0 0 1 0 8zM8 20h.1M12 21h.1M16 20h.1"/>',
  'snail-mail': '<path d="M3 6h18v13H3zM3 7l9 7 9-7"/>',
  'beetle-barrage':
    '<ellipse cx="12" cy="14" rx="6" ry="7"/><path d="M12 7v14M9 4l2 3M15 4l-2 3M3 10l4 2M21 10l-4 2M3 19l4-2M21 19l-4-2"/>',
};
const FALLBACK = '<path d="M12 3l2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5z"/>';

const names = new Map(weapons.map((w) => [w.id, w.name]));

/** Display name of a weapon id (falls back to a tidied id). */
export function weaponName(id: string | null): string {
  if (!id) return '';
  const known = names.get(id);
  if (known) return known;
  const short = id.slice(id.indexOf(':') + 1).replaceAll('-', ' ');
  return short.replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Inline SVG icon (stroke-drawn, inherits `currentColor`). */
export function weaponIcon(id: string | null): string {
  const key = id ? id.slice(id.indexOf(':') + 1) : '';
  return (
    '<svg class="wicon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
    `stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[key] ?? FALLBACK}</svg>`
  );
}
