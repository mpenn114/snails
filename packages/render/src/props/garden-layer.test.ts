import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { SdfGrid } from '@snails/core';
import { TRIANGLE_BUDGETS } from '../style/palette.js';
import { DRESS_KINDS, DRESSING } from './dressing-catalog.js';
import { occludes } from './garden-batch.js';
import { GardenLayer } from './garden-layer.js';
import { clover, grassTuft } from './models-flora.js';

const triangles = (g: THREE.BufferGeometry): number => g.getAttribute('position').count / 3;

/** A flat soil slab 24 x 24 m with its surface at y = 4. */
function slab(): SdfGrid {
  const g = new SdfGrid(48, 24, 48, 0.5);
  for (let z = 0; z < g.nz; z++)
    for (let y = 0; y < g.ny; y++)
      for (let x = 0; x < g.nx; x++) g.data[x + g.nx * (y + g.ny * z)] = y * 0.5 - 4;
  return g;
}

describe('garden scenery', () => {
  it('keeps every model within its triangle budget with finite positions', () => {
    expect(triangles(grassTuft())).toBeLessThanOrEqual(TRIANGLE_BUDGETS.tuft);
    expect(triangles(clover())).toBeLessThanOrEqual(TRIANGLE_BUDGETS.tuft * 2);
    for (const [name, kind] of Object.entries(DRESS_KINDS)) {
      const g = kind.build();
      expect(triangles(g), name).toBeLessThanOrEqual(TRIANGLE_BUDGETS.hero);
      expect(g.getAttribute('color').count, name).toBe(g.getAttribute('position').count);
      expect(g.getAttribute('position').array.every(Number.isFinite), name).toBe(true);
    }
  });

  it('dresses every map style with known kinds', () => {
    for (const set of Object.values(DRESSING)) {
      const used = [...set.litter, ...set.vignettes.flat().map((m) => m[0])];
      for (const name of used) expect(DRESS_KINDS).toHaveProperty(name);
    }
  });

  it('plants on solid ground, keeps tall pieces off snails and drops what is carved', () => {
    const grid = slab();
    const layer = new GardenLayer({
      grid,
      waterLevel: 0,
      style: 'island',
      propCount: 120,
      reducedMotion: true,
    });
    layer.build([{ x: 12, y: 4, z: 12 }]);
    const planted = layer.count;
    expect(planted).toBeGreaterThan(500);
    grid.data.fill(5);
    layer.pruneNow();
    expect(layer.count).toBe(0);
    layer.dispose();
    expect(layer.group.children).toHaveLength(0);
  });

  it('detects a tall piece between the camera and a snail', () => {
    const eye = { x: 0, y: 5, z: -10 };
    const snail = { x: 0, y: 0, z: 10 };
    expect(occludes(eye, snail, { x: 0, y: 0, z: 0 }, 2, 0.8)).toBe(true);
    expect(occludes(eye, snail, { x: 6, y: 0, z: 0 }, 1, 0.8)).toBe(false);
    expect(occludes(eye, snail, { x: 0, y: 0, z: 16 }, 1, 0.8)).toBe(false);
  });
});
