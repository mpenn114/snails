import { describe, expect, it } from 'vitest';
import { Rng } from '../rng.js';
import { DEFAULT_TERRAIN_CONFIG, findSpawnPoints, generateTerrain } from './generator.js';
import { SdfGrid } from './sdf-grid.js';
import { hasOpenView } from './spawn-view.js';

/** Flat ground at y = 2 m with a wall from x = 16 m. */
function walled(): SdfGrid {
  const g = new SdfGrid(48, 40, 48, 0.5);
  for (let z = 0; z < g.nz; z++)
    for (let y = 0; y < g.ny; y++)
      for (let x = 0; x < g.nx; x++)
        g.data[g.index(x, y, z)] = Math.min(y * 0.5 - 2, Math.max(16 - x * 0.5, y * 0.5 - 12));
  return g;
}

describe('open spawn view', () => {
  it('rejects a spot with a wall at its back', () => {
    const g = walled();
    expect(hasOpenView(g, { x: 14, y: 2, z: 12 })).toBe(false);
    expect(hasOpenView(g, { x: 6, y: 2, z: 12 })).toBe(true);
  });

  it.each([1, 3, 7, 12])('highlands seed %i: has room for every spawn in the open', (seed) => {
    const config = { ...DEFAULT_TERRAIN_CONFIG, style: 'highlands' as const };
    const { grid, descriptor } = generateTerrain(config, new Rng(seed));
    const spawns = findSpawnPoints(grid, descriptor, 6, new Rng(seed), 4, (p) =>
      hasOpenView(grid, p),
    );
    expect(spawns).toHaveLength(6);
    expect(spawns.filter((p) => hasOpenView(grid, p)).length).toBe(6);
  });
});
