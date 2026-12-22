import type { TrialAction } from '@snails/core';

/** A three-star script for every trial of chapter 1 (found by search, replayed by the test). */
export const solutions: Record<string, TrialAction[]> = {
  'first-toss': [{ type: 'fire', weapon: 'base:pebble-toss', angle: 0.55, power: 0.48, facing: 0 }],
  'over-the-hill': [
    { type: 'fire', weapon: 'base:pebble-toss', angle: 1.2, power: 0.795, facing: 0 },
  ],
  'high-ground': [{ type: 'fire', weapon: 'base:pebble-toss', angle: 1, power: 0.705, facing: 0 }],
  crosswind: [
    { type: 'fire', weapon: 'base:pebble-toss', angle: 0.35, power: 0.705, facing: -0.07 },
    { type: 'fire', weapon: 'base:pebble-toss', angle: 0.15, power: 0.975, facing: -0.075 },
    { type: 'fire', weapon: 'base:pebble-toss', angle: 0.15, power: 0.93, facing: -0.075 },
  ],
  'two-in-a-row': [
    { type: 'fire', weapon: 'base:pebble-toss', angle: 0.35, power: 0.525, facing: 0 },
    { type: 'fire', weapon: 'base:pebble-toss', angle: 0.55, power: 0.66, facing: 0 },
  ],
  'roll-with-it': [
    { type: 'fire', weapon: 'base:pebble-roller', angle: 0.75, power: 0.12, facing: 0.07 },
  ],
};
