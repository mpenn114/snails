import { describe, expect, it } from 'vitest';
import { spacedPoints } from './ghost-shot.js';

describe('ghost shot dots', () => {
  it('places evenly spaced dots across uneven samples', () => {
    const path = [0, 0.4, 2.5, 3].map((x) => ({ x, y: 0, z: 0 }));
    expect(spacedPoints(path, 1).map((p) => Math.round(p.x * 10) / 10)).toEqual([0, 1, 2, 3]);
    expect(spacedPoints([], 1)).toEqual([]);
  });
});
