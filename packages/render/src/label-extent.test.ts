import { describe, expect, it } from 'vitest';
import { labelExtent } from './label-extent.js';

describe('labelExtent', () => {
  it('covers pip, bar and halo, and grows with the plate', () => {
    const bar = labelExtent(1, false);
    expect(bar.cx - bar.w / 2).toBeLessThan(-1.3);
    expect(bar.cx + bar.w / 2).toBeGreaterThan(0.77);
    const plate = labelExtent(1, true);
    expect(plate.h).toBeGreaterThan(bar.h * 1.8);
    expect(plate.w).toBeGreaterThanOrEqual(2.8);
  });

  it('scales with the label factor', () => {
    expect(labelExtent(2, false).w).toBeCloseTo(labelExtent(1, false).w * 2);
  });
});
