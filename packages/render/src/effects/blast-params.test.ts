import { describe, expect, it } from 'vitest';
import { PALETTE, colorDistance } from '../style/palette.js';
import {
  DEBRIS_COLOURS,
  blastCounts,
  debrisScale,
  emberAlpha,
  emberScale,
  fireAlpha,
  fireColour,
  FLASH_GAIN,
  FLASH_LIFE,
  RING_GAIN,
  fireCount,
  fireScale,
  flashOpacity,
  pickDebrisColour,
  puffScale,
  ringOpacity,
  ringScale,
  smokeAlpha,
  smokeColour,
  smokeScale,
} from './blast-params.js';
import { TRAIL_COLOUR } from './pebble-geometry.js';

describe('blastCounts', () => {
  it('grows with radius and stays inside art-direction ranges at radius 4', () => {
    const c = blastCounts(4, 1);
    expect(c.smoke).toBeGreaterThanOrEqual(5);
    expect(c.smoke).toBeLessThanOrEqual(20);
    expect(c.debris).toBeGreaterThanOrEqual(6);
    const small = blastCounts(1, 1);
    expect(small.smoke).toBeLessThan(c.smoke);
    expect(small.debris).toBeLessThan(c.debris);
    expect(small.sparks).toBeLessThan(c.sparks);
  });
  it('scales down with quality and is empty at zero', () => {
    const hi = blastCounts(4, 1);
    const mob = blastCounts(4, 0.25);
    expect(mob.smoke).toBeLessThan(hi.smoke);
    expect(mob.debris).toBeLessThan(hi.debris);
    expect(blastCounts(4, 0)).toEqual({ smoke: 0, debris: 0, sparks: 0 });
  });
});

describe('curves', () => {
  it('smoke keeps swelling while it fades out', () => {
    expect(smokeScale(0)).toBeCloseTo(0.45);
    expect(smokeScale(0.5)).toBeGreaterThan(smokeScale(0.1));
    expect(smokeScale(1)).toBeGreaterThan(smokeScale(0.5));
  });
  it('debris holds size then shrinks; puff and ring end at zero', () => {
    expect(debrisScale(0.5)).toBe(1);
    expect(debrisScale(1)).toBeCloseTo(0);
    expect(puffScale(1)).toBeCloseTo(0);
    expect(puffScale(0.1)).toBeGreaterThan(0.5);
    expect(ringOpacity(1)).toBeCloseTo(0);
    expect(ringOpacity(0.05)).toBeGreaterThan(0.7);
    expect(RING_GAIN).toBeGreaterThan(1);
    expect(FLASH_GAIN).toBeGreaterThan(1);
    expect(FLASH_LIFE).toBeLessThan(0.2);
    expect(ringScale(1)).toBeCloseTo(1);
    expect(flashOpacity(0)).toBeLessThanOrEqual(1);
    expect(flashOpacity(1)).toBe(0);
  });
  it('smoke colour starts warm white and ends darker grey', () => {
    const a = [0, 0, 0];
    const b = [0, 0, 0];
    smokeColour(0, a);
    smokeColour(1, b);
    expect(a[0]).toBeGreaterThan(0.35);
    expect((b[0] ?? 1) + (b[1] ?? 1) + (b[2] ?? 1)).toBeLessThan((a[0] ?? 0) * 3 * 0.7);
    expect(Math.abs((b[0] ?? 0) - (b[2] ?? 0))).toBeLessThan(0.15);
    expect(smokeAlpha(0.1)).toBeGreaterThan(0.4);
    expect(smokeAlpha(0.1)).toBeLessThan(0.8);
    expect(smokeAlpha(0)).toBeCloseTo(0);
    expect(smokeAlpha(1)).toBeCloseTo(0);
  });
});

describe('debris colours', () => {
  it('come only from the terrain palette and cover each entry', () => {
    const allowed: number[] = [PALETTE.soil, PALETTE.grassTop, PALETTE.deepSoil, PALETTE.rock];
    const seen = new Set<number>();
    for (let i = 0; i < 100; i++) seen.add(pickDebrisColour(i / 100));
    for (const c of seen) expect(allowed).toContain(c);
    expect(seen.size).toBe(DEBRIS_COLOURS.length);
  });
});

describe('trail colour contrast', () => {
  it('differs from grass, sky, soil and water by delta E over 25', () => {
    for (const bg of [PALETTE.grassTop, PALETTE.skyTop, PALETTE.soil, PALETTE.waterShallow]) {
      expect(colorDistance(TRAIL_COLOUR, bg)).toBeGreaterThan(25);
    }
  });
});

describe('fire and ember curves', () => {
  it('fire count scales with radius and quality and is zero at quality 0', () => {
    expect(fireCount(6, 1)).toBeGreaterThan(fireCount(1, 1));
    expect(fireCount(4, 0.25)).toBeLessThan(fireCount(4, 1));
    expect(fireCount(4, 0)).toBe(0);
    expect(fireCount(100, 2)).toBeLessThanOrEqual(14);
  });
  it('fire is white hot at birth and a dim ember red at death', () => {
    const a = [0, 0, 0];
    const b = [0, 0, 0];
    fireColour(0, a);
    fireColour(1, b);
    expect(a[2]).toBeGreaterThan(1);
    expect(b[0]).toBeGreaterThan((b[2] ?? 0) * 2);
    expect(b[0]).toBeLessThan(0.5);
    expect(fireAlpha(0.02)).toBeGreaterThan(0.3);
    expect(fireAlpha(1)).toBe(0);
    expect(fireScale(0.4)).toBeGreaterThan(fireScale(0));
    expect(fireScale(1)).toBeLessThan(fireScale(0.4));
  });
  it('embers shrink and fade over their life', () => {
    expect(emberScale(0)).toBeGreaterThan(emberScale(1));
    expect(emberAlpha(0)).toBeGreaterThan(emberAlpha(0.5));
    expect(emberAlpha(1)).toBe(0);
  });
});
