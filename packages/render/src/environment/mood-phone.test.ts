import { describe, expect, it } from 'vitest';
import { MOODS, phoneMood } from './mood.js';

describe('phoneMood', () => {
  it('brightens the dim times of day and leaves daylight alone', () => {
    expect(phoneMood(MOODS.noon)).toBe(MOODS.noon);
    for (const name of ['golden', 'dusk'] as const) {
      const lit = phoneMood(MOODS[name]);
      expect(lit.hemiIntensity).toBeGreaterThan(MOODS[name].hemiIntensity);
      expect(lit.sunIntensity).toBeGreaterThan(MOODS[name].sunIntensity);
      expect(lit.shadowIntensity).toBeLessThanOrEqual(MOODS[name].shadowIntensity);
    }
  });
});
