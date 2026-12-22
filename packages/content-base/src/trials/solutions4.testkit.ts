import type { TrialAction } from '@snails/core';

/** A three-star script for every trial of chapter 4 (found by search, replayed by the test). */
export const solutions: Record<string, TrialAction[]> = {
  conkered: [
    { type: 'fire', weapon: 'base:conker-splitter', angle: 0.35, power: 0.165, facing: 0 },
    { type: 'fire', weapon: 'base:conker-splitter', angle: 0.15, power: 0.255, facing: 0 },
  ],
  'egg-on-face': [{ type: 'fire', weapon: 'base:egg-timer', angle: 0.75, power: 0.75, facing: 0 }],
  seasoned: [{ type: 'fire', weapon: 'base:salt-shaker', angle: 0.75, power: 0.345, facing: 0 }],
  'one-for-all': [
    { type: 'fire', weapon: 'base:pebble-toss', angle: 0.75, power: 0.525, facing: 0 },
  ],
  'tight-budget': [
    { type: 'fire', weapon: 'base:pebble-toss', angle: 1, power: 0.435, facing: 0 },
    { type: 'fire', weapon: 'base:pebble-toss', angle: 0.75, power: 0.525, facing: 0 },
    { type: 'fire', weapon: 'base:pebble-toss', angle: 0.75, power: 0.615, facing: 0 },
  ],
  'grand-finale': [
    { type: 'fire', weapon: 'base:pebble-roller', angle: 0.15, power: 0.21, facing: 0 },
  ],
};
