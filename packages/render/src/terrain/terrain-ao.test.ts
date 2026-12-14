import { describe, expect, it } from 'vitest';
import { SdfGrid } from '@snails/core';
import { bakeAmbientOcclusion } from './terrain-ao.js';

/** Grid with a flat floor at y=8 (solid below). */
function floorGrid(): SdfGrid {
  const g = new SdfGrid(40, 24, 40, 1, 1, 8);
  for (let z = 0; z < g.nz; z++) {
    for (let y = 0; y < g.ny; y++) {
      for (let x = 0; x < g.nx; x++) g.data[g.index(x, y, z)] = y - 8;
    }
  }
  return g;
}

describe('bakeAmbientOcclusion', () => {
  it('leaves open ground unoccluded', () => {
    const g = floorGrid();
    const out = new Float32Array(4);
    bakeAmbientOcclusion(g, new Float32Array([10, 8, 10]), new Float32Array([0, 1, 0]), out);
    expect(out[3]).toBeLessThan(0.05);
  });

  it('occludes a vertex facing a nearby wall and stays within 0..1', () => {
    const g = floorGrid();
    // Probe sideways into solid ground: a vertex on a wall seen from inside.
    const out = new Float32Array(4);
    bakeAmbientOcclusion(g, new Float32Array([10, 8, 10]), new Float32Array([0, -1, 0]), out);
    expect(out[3]).toBeGreaterThan(0.6);
    expect(out[3]).toBeLessThanOrEqual(1);
  });

  it('cheap mode writes only the 4th component and never touches material weights', () => {
    const g = floorGrid();
    const out = new Float32Array([1, 0, 1, 0]);
    bakeAmbientOcclusion(g, new Float32Array([10, 8, 10]), new Float32Array([0, -1, 0]), out, true);
    expect([out[0], out[1], out[2]]).toEqual([1, 0, 1]);
    expect(out[3]).toBeGreaterThan(0.5);
  });

  it('ignores probes that leave the grid', () => {
    const g = floorGrid();
    const out = new Float32Array(4);
    bakeAmbientOcclusion(g, new Float32Array([0.5, 8, 0.5]), new Float32Array([-1, 0, -1]), out);
    expect(out[3]).toBe(0);
  });
});
