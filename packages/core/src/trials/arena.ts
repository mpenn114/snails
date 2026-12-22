import { MATERIAL_ROCK, MATERIAL_SOIL } from '../terrain/materials.js';
import { SdfGrid } from '../terrain/sdf-grid.js';
import type { TerrainDescriptor } from '../state/types.js';
import type { Arena } from './schema.js';

const CELL = 0.5;
const HEIGHT_CELLS = 48;
/** Water level of every trial arena, metres above the grid floor. */
export const TRIAL_WATER = 4;
const SEA_DEPTH = 2.5;
const EDGE_FALLOFF = 2;

function riseAt(arena: Arena, x: number): number {
  const knots = arena.profile;
  for (let i = 1; i < knots.length; i++) {
    const [x1, h1] = knots[i] as [number, number];
    if (x > x1) continue;
    const [x0, h0] = knots[i - 1] as [number, number];
    return x1 === x0 ? h1 : h0 + ((Math.max(x0, x) - x0) / (x1 - x0)) * (h1 - h0);
  }
  return (knots[knots.length - 1] as [number, number])[1];
}

/** Builds the voxel terrain of a trial arena. Pure: the same arena gives the same grid. */
export function generateArenaTerrain(arena: Arena): {
  grid: SdfGrid;
  descriptor: TerrainDescriptor;
} {
  const nx = Math.round(arena.length / CELL);
  const nz = Math.round(arena.width / CELL);
  const grid = new SdfGrid(nx, HEIGHT_CELLS, nz, CELL);
  const band = 4 * CELL;
  const sea = TRIAL_WATER - SEA_DEPTH;
  for (let z = 0; z < nz; z++) {
    const k = Math.min(1, (Math.min(z, nz - 1 - z) * CELL) / EDGE_FALLOFF);
    for (let x = 0; x < nx; x++) {
      const h = sea + (TRIAL_WATER + riseAt(arena, x * CELL) - sea) * k;
      for (let y = 0; y < HEIGHT_CELLS; y++) {
        const i = grid.index(x, y, z);
        grid.data[i] = Math.max(-band, Math.min(band, y * CELL - h));
        grid.materials[i] = h - y * CELL > 5 ? MATERIAL_ROCK : MATERIAL_SOIL;
      }
    }
  }
  for (const id of grid.chunkIds()) grid.markDirty(id);
  return {
    grid,
    descriptor: { nx, ny: HEIGHT_CELLS, nz, cellSize: CELL, waterLevel: TRIAL_WATER },
  };
}
