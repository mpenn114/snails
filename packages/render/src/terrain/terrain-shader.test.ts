import { describe, expect, it } from 'vitest';
import { TERRAIN_FRAGMENT_COLOR } from './terrain-shader.js';

describe('terrain shader macro look', () => {
  it('reads baked AO from aMatW.w and applies it', () => {
    expect(TERRAIN_FRAGMENT_COLOR).toContain('float ao = vMatW.w;');
    expect(TERRAIN_FRAGMENT_COLOR).toMatch(/col \*= 1\.0 - [\d.]+ \* ao/);
  });

  it('builds cliff strata from per-layer hashed cells, not a plain sine stripe', () => {
    expect(TERRAIN_FRAGMENT_COLOR).toContain('float sCell = floor(sT);');
    expect(TERRAIN_FRAGMENT_COLOR).not.toContain('sin(wp.y * 2.4');
  });

  it('has low-frequency grass and dirt patch fields', () => {
    expect(TERRAIN_FRAGMENT_COLOR).toContain('dryness');
    expect(TERRAIN_FRAGMENT_COLOR).toContain('bareDirt');
  });
});
