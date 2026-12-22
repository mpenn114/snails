import { describe, expect, it } from 'vitest';
import { MatchSettings } from './common.js';
import { MATCH_PRESETS, applyPreset, matchingPreset } from './presets.js';

describe('match presets', () => {
  const base = MatchSettings.parse({ seed: 7, mapStyle: 'canyon', controlMode: 'hotSeat' });

  it('always produce valid settings and keep seed, map and controls', () => {
    for (const p of MATCH_PRESETS) {
      const s = MatchSettings.parse(applyPreset(base, p));
      expect([s.seed, s.mapStyle, s.controlMode]).toEqual([7, 'canyon', 'hotSeat']);
      expect(matchingPreset(s)?.id).toBe(p.id);
    }
  });

  it('detects customised settings', () => {
    expect(matchingPreset({ ...base, turnTimeSeconds: 33 })).toBeUndefined();
  });
});
