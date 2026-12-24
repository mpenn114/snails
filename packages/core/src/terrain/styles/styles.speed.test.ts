import { describe, expect, it } from 'vitest';
import { Rng } from '../../rng.js';
import { MAP_SIZE_CELLS } from '../../rules/match-settings.js';
import { cpuMs } from '../cpu-clock.testkit.js';
import { DEFAULT_TERRAIN_CONFIG, generateTerrain } from '../generator.js';
import { TERRAIN_STYLES } from './types.js';

// Coverage tracking slows the measured code itself, so CI times these files in a step of their own
// (`pnpm test:speed`) and leaves `*.speed.test.ts` out of the coverage run.
describe.each(TERRAIN_STYLES)('terrain style %s', (style) => {
  const C = { ...DEFAULT_TERRAIN_CONFIG, style };

  it('is quick to generate', () => {
    const t0 = cpuMs();
    generateTerrain(C, new Rng(11));
    expect(cpuMs() - t0).toBeLessThan(1500);
  });

  it('is quick to generate on a huge map', () => {
    const n = MAP_SIZE_CELLS.huge;
    const t0 = cpuMs();
    generateTerrain({ ...C, nx: n, nz: n }, new Rng(7));
    expect(cpuMs() - t0).toBeLessThan(3000);
  });
});
