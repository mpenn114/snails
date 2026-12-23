import type { ValueNoise } from './noise.js';
import {
  MATERIAL_CLAY as MATERIAL_CLAYImport,
  MATERIAL_ROCK as MATERIAL_ROCKImport,
  MATERIAL_SAND as MATERIAL_SANDImport,
  MATERIAL_SOIL as MATERIAL_SOILImport,
} from './materials.js';

// Bound locally: test transforms turn every use of an import into a getter call, and these are
// used once or more per cell.
const MATERIAL_CLAY = MATERIAL_CLAYImport;
const MATERIAL_ROCK = MATERIAL_ROCKImport;
const MATERIAL_SAND = MATERIAL_SANDImport;
const MATERIAL_SOIL = MATERIAL_SOILImport;

/** Inputs for {@link materialForCell}. */
export interface StrataParams {
  /** Cell edge length (m). */
  cellSize: number;
  /** World Y of the water surface (m). */
  waterLevel: number;
}

/** Metres of topsoil (or beach sand) at the surface. */
const TOPSOIL = 1.2;
/** Depth below the surface at which solid rock begins (m). */
const BEDROCK_DEPTH = 5.5;
/** Vertical period of clay layers (m) and their thickness (m). */
const CLAY_PERIOD = 4;
const CLAY_THICKNESS = 1.3;

/** Last column's clay wobble, so a column costs one 2D noise lookup, not one per cell. */
const column = { noise: null as ValueNoise | null, wx: NaN, wz: NaN, wobble: 0 };

function wobbleAt(noise: ValueNoise, wx: number, wz: number): number {
  if (column.noise !== noise || column.wx !== wx || column.wz !== wz) {
    column.noise = noise;
    column.wx = wx;
    column.wz = wz;
    column.wobble = noise.fbm2(wx * 0.07 + 31, wz * 0.07 - 17, 2) * 4;
  }
  return column.wobble;
}

/**
 * Deterministic material of one solid cell: sand on beaches, soil on top, wobbly clay layers
 * below, rock boulders and bedrock at depth. Pure function of the noise field (already seeded
 * from the map seed), the cell and the column's surface height `h` (m); consumes no randomness.
 */
export function materialForCell(
  noise: ValueNoise,
  p: StrataParams,
  x: number,
  y: number,
  z: number,
  h: number,
): number {
  const cs = p.cellSize;
  const yy = y * cs;
  const depth = h - yy;
  const wx = x * cs;
  const wz = z * cs;
  if (h < p.waterLevel + 1.2 && depth < 3.5) return MATERIAL_SAND;
  if (depth < TOPSOIL) return MATERIAL_SOIL;
  const wobble = wobbleAt(noise, wx, wz);
  if (depth > BEDROCK_DEPTH + wobble * 0.5) return MATERIAL_ROCK;
  if (depth > 2 && noise.fbm3(wx * 0.16 + 5, yy * 0.2, wz * 0.16 - 9, 2) > 0.62) {
    return MATERIAL_ROCK;
  }
  const band = (((yy + wobble) % CLAY_PERIOD) + CLAY_PERIOD) % CLAY_PERIOD;
  return band < CLAY_THICKNESS ? MATERIAL_CLAY : MATERIAL_SOIL;
}
