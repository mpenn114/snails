import { describe, expect, it } from 'vitest';
import { logoSvg } from './logo.js';

const ids = (svg: string): string[] => [...svg.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]!);
const refs = (svg: string): string[] => [...svg.matchAll(/url\(#([^)]+)\)/g)].map((m) => m[1]!);

describe('logoSvg', () => {
  it('gives every copy its own gradients and refers only to them', () => {
    const [a, b] = [logoSvg(), logoSvg()];
    expect(ids(a).filter((id) => ids(b).includes(id))).toEqual([]);
    for (const svg of [a, b]) {
      expect(refs(svg).length).toBeGreaterThan(0);
      for (const ref of refs(svg)) expect(ids(svg)).toContain(ref);
    }
  });
});
