import { describe, expect, it } from 'vitest';
import { HAT_IDS, HAT_NAMES, buildHat, defaultHat, isHatId } from './index.js';

describe('hats', () => {
  it('has sixteen uniquely named hats', () => {
    expect(HAT_IDS).toHaveLength(16);
    expect(new Set(Object.values(HAT_NAMES)).size).toBe(16);
  });
  it.each(HAT_IDS)('builds %s with colours, finite data and a small budget', (id) => {
    const { body } = buildHat(id);
    const pos = body.getAttribute('position');
    expect(body.getAttribute('color').count).toBe(pos.count);
    for (const v of pos.array) expect(Number.isFinite(v)).toBe(true);
    expect(pos.count / 3).toBeLessThan(3500);
    body.computeBoundingBox();
    expect(body.boundingBox!.max.y).toBeLessThan(0.55);
    const low = buildHat(id, 1).body.getAttribute('position').count;
    expect(low).toBeLessThanOrEqual(pos.count);
  });
  it('assigns defaults deterministically and validates ids', () => {
    expect(defaultHat('t1|s2')).toBe(defaultHat('t1|s2'));
    const used = new Set(Array.from({ length: 200 }, (_, i) => defaultHat(`t|${i}`)));
    expect(used.size).toBeGreaterThan(10);
    expect(isHatId('crown')).toBe(true);
    expect(isHatId('sombrero')).toBe(false);
  });
});
