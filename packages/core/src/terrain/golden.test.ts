import { describe, expect, it } from 'vitest';
import { Rng } from '../rng.js';
import { DEFAULT_TERRAIN_CONFIG, generateTerrain } from './generator.js';
import { TERRAIN_STYLES, type TerrainStyle } from './styles/types.js';

/**
 * Golden hashes of generated terrain. Servers and phones build the map from the seed alone and
 * replays depend on it, so an optimisation must not change one bit. Update these only when the
 * map is meant to change.
 */
const GOLDEN: Record<TerrainStyle, readonly [seed1: string, seed7: string, huge42: string]> = {
  island: ['28373281', '3dd5c729', '6ff2591d'],
  archipelago: ['c9e08326', 'd52b632c', '25183a06'],
  highlands: ['b5c6c4bc', 'ec278da1', '43e1e526'],
  caverns: ['9c659a63', '5ba08b5a', '9f347bc4'],
  canyon: ['d355649c', 'dbf74cc7', '46d2442c'],
};

/** FNV-1a over the raw bytes of the voxel and material arrays. */
function hashTerrain(style: TerrainStyle, edge: number, seed: number): string {
  const config = { ...DEFAULT_TERRAIN_CONFIG, style, nx: edge, nz: edge };
  const { grid } = generateTerrain(config, new Rng(seed));
  let h = 0x811c9dc5;
  for (const array of [grid.data, grid.materials]) {
    for (const byte of new Uint8Array(array.buffer, array.byteOffset, array.byteLength)) {
      h = Math.imul(h ^ byte, 0x01000193) >>> 0;
    }
  }
  return h.toString(16).padStart(8, '0');
}

describe.each(TERRAIN_STYLES)('golden terrain: %s', (style) => {
  it('is bit-identical to the recorded maps', () => {
    const got = [hashTerrain(style, 96, 1), hashTerrain(style, 96, 7), hashTerrain(style, 192, 42)];
    expect(got).toEqual(GOLDEN[style]);
  });
});
