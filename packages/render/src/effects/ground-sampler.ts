import type { SdfGrid } from '@snails/core';
import { PALETTE, TERRAIN_THEMES } from '../style/palette.js';
import type { GroundColours } from './burst-recipes.js';
import type { GroundSampler } from './ground-wave.js';

/** Metres searched downwards before giving up (open water or a deep hole). */
const SEARCH = 12;

/** A {@link GroundSampler} that marches down the terrain grid to the first solid sample. */
export function gridGroundSampler(grid: SdfGrid): GroundSampler {
  const step = grid.cellSize * 0.8;
  const p = { x: 0, y: 0, z: 0 };
  return (x, z, fromY) => {
    p.x = x;
    p.z = z;
    for (let y = fromY; y > fromY - SEARCH; y -= step) {
      p.y = y;
      if (grid.isSolid(p)) return y + step * 0.5;
    }
    return fromY - SEARCH;
  };
}

/** Lightens a colour towards white by `k`. */
function pale(colour: number, k: number): number {
  const mix = (shift: number): number => {
    const c = (colour >> shift) & 255;
    return Math.round(c + (255 - c) * k) << shift;
  };
  return mix(16) | mix(8) | mix(0);
}

/** Debris and dust colours of a map style, matching the terrain. */
export function groundColoursFor(style: keyof typeof TERRAIN_THEMES): GroundColours {
  const theme = TERRAIN_THEMES[style];
  const soil = theme.soil ?? PALETTE.soil;
  return {
    grass: theme.grass ?? PALETTE.grassTop,
    soil,
    deepSoil: theme.deepSoil ?? PALETTE.deepSoil,
    rock: theme.rock ?? PALETTE.rock,
    dust: pale(theme.sand ?? soil, 0.55),
  };
}
