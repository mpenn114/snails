import { DEFAULT_MATCH_SETTINGS } from '@snails/core';
import type { MatchSettings } from './common.js';

/** A named bundle of match settings offered in the lobby and on the solo setup screen. */
export interface MatchPreset {
  id: string;
  name: string;
  /** One short line shown under the name. */
  blurb: string;
  /** Settings changed from the Classic defaults; seed, map style and control mode are kept. */
  patch: Partial<MatchSettings>;
}

/** Fields a preset owns; anything it does not set goes back to the Classic default. */
const OWNED = [
  'turnTimeSeconds',
  'snailsPerTeam',
  'startingHealth',
  'mapSize',
  'wind',
  'crates',
  'crateMax',
  'suddenDeathRound',
  'fallDamage',
  'research',
  'mode',
] as const;

/** The quick-pick presets, in display order. */
export const MATCH_PRESETS: readonly MatchPreset[] = [
  {
    id: 'standard',
    name: 'Standard',
    blurb: '3 snails, 45 s turns',
    patch: {},
  },
  {
    id: 'quick',
    name: 'Quick',
    blurb: 'Small map, over in minutes',
    patch: {
      turnTimeSeconds: 25,
      snailsPerTeam: 2,
      startingHealth: 50,
      mapSize: 'small',
      suddenDeathRound: 6,
      research: 'fast',
    },
  },
  {
    id: 'epic',
    name: 'Epic',
    blurb: 'Big armies, big map',
    patch: {
      turnTimeSeconds: 60,
      snailsPerTeam: 5,
      startingHealth: 150,
      mapSize: 'large',
      suddenDeathRound: 14,
    },
  },
  {
    id: 'chaos',
    name: 'Chaos',
    blurb: 'Storms and falling crates',
    patch: {
      turnTimeSeconds: 30,
      wind: 'storm',
      crates: 'frequent',
      crateMax: 6,
      fallDamage: 'high',
      suddenDeathRound: 8,
      research: 'fast',
    },
  },
  {
    id: 'sniper',
    name: 'Sniper',
    blurb: 'Fragile snails, no crates',
    patch: { startingHealth: 50, snailsPerTeam: 4, crates: 'off', fallDamage: 'off' },
  },
];

/**
 * Settings after picking a preset on top of the current ones.
 * @param current settings in force
 * @param preset preset to apply
 */
export function applyPreset(current: MatchSettings, preset: MatchPreset): MatchSettings {
  const reset = Object.fromEntries(OWNED.map((k) => [k, DEFAULT_MATCH_SETTINGS[k]]));
  return { ...current, ...reset, ...preset.patch } as MatchSettings;
}

/**
 * The preset the settings currently equal, or undefined when customised.
 * @param s settings to match
 */
export function matchingPreset(s: MatchSettings): MatchPreset | undefined {
  return MATCH_PRESETS.find((p) => {
    const want = applyPreset(s, p);
    return OWNED.every((k) => want[k] === s[k]);
  });
}
