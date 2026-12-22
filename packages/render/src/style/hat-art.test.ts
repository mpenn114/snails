import { describe, expect, it } from 'vitest';
import { HAT_CHOICES, hatArtSvg, teamHatLookup } from './hat-art.js';

describe('hat art', () => {
  it('draws every choice differently', () => {
    const svgs = new Set(HAT_CHOICES.map((c) => hatArtSvg(c.id)));
    expect(svgs.size).toBe(HAT_CHOICES.length);
  });
  it('dresses only the snails of teams that picked a known hat', () => {
    const hatOf = teamHatLookup([
      { hat: 'crown', snails: [{ id: 'a' }] },
      { hat: 'nope', snails: [{ id: 'b' }] },
      { snails: [{ id: 'c' }] },
    ]);
    expect([hatOf('a'), hatOf('b'), hatOf('c')]).toEqual(['crown', null, null]);
  });
});
