import type { TrialAction } from '@snails/core';

/** A three-star script for every trial of chapter 2 (found by search, replayed by the test). */
export const solutions: Record<string, TrialAction[]> = {
  'bath-time': [{ type: 'fire', weapon: 'base:pebble-toss', angle: 0.75, power: 0.435, facing: 0 }],
  'bless-you': [{ type: 'fire', weapon: 'base:pepper-sneeze', angle: 0, power: 1, facing: 0 }],
  whirlpool: [{ type: 'fire', weapon: 'base:dew-whirl', angle: 0.75, power: 0.615, facing: 0.07 }],
  'island-hopping': [
    { type: 'fire', weapon: 'base:pebble-roller', angle: 0.75, power: 0.525, facing: 0 },
  ],
  'barrel-of-laughs': [
    { type: 'fire', weapon: 'base:pebble-toss', angle: 0.75, power: 0.57, facing: 0 },
  ],
  'chain-mail': [
    { type: 'fire', weapon: 'base:pebble-toss', angle: 0.75, power: 0.435, facing: 0 },
  ],
};
