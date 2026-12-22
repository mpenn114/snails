import { describe, expect, it } from 'vitest';
import { PALETTE, colorDistance } from '../style/palette.js';
import { FLASH_LIFE, debrisScale, wispAlpha, wispScale } from './blast-params.js';
import { TRAIL_COLOUR } from './pebble-geometry.js';

describe('curves', () => {
  it('debris holds its size then shrinks away', () => {
    expect(debrisScale(0.5)).toBe(1);
    expect(debrisScale(1)).toBeCloseTo(0);
    expect(FLASH_LIFE).toBeLessThan(0.2);
  });
  it('trail wisps swell while they fade', () => {
    expect(wispScale(1)).toBeGreaterThan(wispScale(0));
    expect(wispAlpha(0.1)).toBeGreaterThan(wispAlpha(0.9));
    expect(wispAlpha(1)).toBe(0);
  });
});

describe('trail colour contrast', () => {
  it('differs from grass, sky, soil and water by delta E over 25', () => {
    for (const bg of [PALETTE.grassTop, PALETTE.skyTop, PALETTE.soil, PALETTE.waterShallow]) {
      expect(colorDistance(TRAIL_COLOUR, bg)).toBeGreaterThan(25);
    }
  });
});
