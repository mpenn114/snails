import { TEAM_COLORS, TEAM_COLOR_NAMES, hexToCss } from './palette.js';
import { shellPatternForTeam } from '../snail/shell-pattern.js';

/**
 * One distinct shape glyph per team slot, indexed like {@link TEAM_COLORS} and the shell pattern
 * ({@link shellPatternForTeam}). It is the second, non-colour channel for team identity.
 */
export const TEAM_GLYPHS: readonly string[] = [
  '▲', // triangle
  '■', // square
  '◆', // diamond
  '★', // star
  '✚', // plus
  '⬢', // hexagon
  '▼', // down triangle
  '✖', // cross
];

/**
 * Glyph for a team slot; wraps like the shell pattern so glyph and pattern always agree.
 * @param teamIndex team slot index (palette order)
 */
export function teamGlyph(teamIndex: number): string {
  return TEAM_GLYPHS[shellPatternForTeam(teamIndex) % TEAM_GLYPHS.length]!;
}

/**
 * Team slot for a CSS hex colour, or -1 when it is not one of the team palette colours.
 * @param css colour such as `#e5283f` (case-insensitive)
 */
export function teamIndexForColour(css: string | null | undefined): number {
  if (!css) return -1;
  const c = css.toLowerCase();
  return TEAM_COLORS.findIndex((hex) => hexToCss(hex).toLowerCase() === c);
}

/**
 * Glyph for a team colour; empty for colours outside the palette.
 * @param css CSS hex colour
 */
export function teamGlyphForColour(css: string | null | undefined): string {
  const i = teamIndexForColour(css);
  return i < 0 ? '' : teamGlyph(i);
}

/**
 * Accessible name for a team colour ("cherry"), or empty when it is not a palette colour.
 * @param css CSS hex colour
 */
export function teamColourName(css: string | null | undefined): string {
  const i = teamIndexForColour(css);
  return i < 0 ? '' : (TEAM_COLOR_NAMES[i] ?? '');
}

/**
 * Inline marker HTML: the glyph with a screen reader label (empty if the colour is unknown).
 * @param css CSS hex colour
 */
export function teamMarkerHtml(css: string | null | undefined): string {
  const g = teamGlyphForColour(css);
  if (!g) return '';
  return `<span class="team-glyph" role="img" aria-label="${teamColourName(css)}">${g}</span>`;
}

/** A point of a glyph outline, x right and y up, within the unit circle or square. */
export type GlyphPoint = [number, number];

const ngon = (n: number, rot: number): GlyphPoint[] =>
  Array.from({ length: n }, (_, i): GlyphPoint => {
    const a = rot + (i / n) * Math.PI * 2;
    return [Math.cos(a), Math.sin(a)];
  });

const star = (): GlyphPoint[] =>
  Array.from({ length: 10 }, (_, i): GlyphPoint => {
    const a = Math.PI / 2 + (i / 10) * Math.PI * 2;
    const r = i % 2 === 0 ? 1 : 0.45;
    return [Math.cos(a) * r, Math.sin(a) * r];
  });

const plus = (t: number): GlyphPoint[] => [
  [-t, 1],
  [t, 1],
  [t, t],
  [1, t],
  [1, -t],
  [t, -t],
  [t, -1],
  [-t, -1],
  [-t, -t],
  [-1, -t],
  [-1, t],
  [-t, t],
];

const turned = (pts: GlyphPoint[]): GlyphPoint[] =>
  pts.map(([x, y]): GlyphPoint => [(x - y) * Math.SQRT1_2, (x + y) * Math.SQRT1_2]);

/**
 * Outline of each glyph in {@link TEAM_GLYPHS}, same order: the one shape used for 3D labels and
 * shell decals, so they always agree with the HUD's text glyph.
 */
export const GLYPH_OUTLINES: readonly (readonly GlyphPoint[])[] = [
  ngon(3, Math.PI / 2),
  ngon(4, Math.PI / 4),
  ngon(4, 0),
  star(),
  plus(0.34),
  ngon(6, 0),
  ngon(3, -Math.PI / 2),
  turned(plus(0.3)),
];

/**
 * Team slot used for glyph, pip, decal and pattern: the palette slot of the team colour, so a
 * picked colour keeps its shape everywhere; other colours fall back to the team order.
 */
export function teamSlot(colour: number, teamIndex: number): number {
  const i = teamIndexForColour(hexToCss(colour));
  return i < 0 ? teamIndex : i;
}
