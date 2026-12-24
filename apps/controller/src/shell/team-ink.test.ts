import { describe, expect, it } from 'vitest';
import { PALETTE } from '../ui/lobby-logic';
import { contrast, inkOn } from './team-ink';

describe('team colours', () => {
  it('carry a readable glyph in every one of the eight colours', () => {
    expect(PALETTE).toHaveLength(8);
    for (const c of PALETTE) expect(contrast(c, inkOn(c)), c).toBeGreaterThanOrEqual(4.5);
  });

  it('keep chip text (paper on ink) readable whatever the team', () => {
    expect(contrast('#fdf6e3', '#2b2438')).toBeGreaterThanOrEqual(7);
  });
});
