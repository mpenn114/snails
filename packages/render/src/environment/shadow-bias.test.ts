import { describe, expect, it } from 'vitest';
import { shadowNormalBias } from './lighting.js';

describe('shadowNormalBias', () => {
  it('covers more than a texel on small maps, so slopes do not stripe', () => {
    for (const size of [512, 1024, 2048])
      expect(shadowNormalBias(115, size)).toBeGreaterThan(115 / size);
  });

  it('never goes below the old value, which keeps fine shadows attached', () => {
    expect(shadowNormalBias(20, 2048)).toBe(0.05);
  });
});
