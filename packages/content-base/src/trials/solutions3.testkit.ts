import type { TrialAction } from '@snails/core';

/** A three-star script for every trial of chapter 3 (found by search, replayed by the test). */
export const solutions: Record<string, TrialAction[]> = {
  'morning-crawl': [{ type: 'move', facing: 0, ticks: 300 }],
  'mind-the-gap': [
    { type: 'move', facing: 0, ticks: 300, hop: 'backflip' },
    { type: 'move', facing: 0, ticks: 0, hop: 'jump' },
    { type: 'move', facing: 0, ticks: 0, hop: 'jump' },
  ],
  'flip-out': [
    { type: 'move', facing: 0, ticks: 0, hop: 'jump' },
    { type: 'move', facing: 3.142, ticks: 0, hop: 'backflip' },
    { type: 'move', facing: 0, ticks: 40 },
  ],
  'special-delivery': [
    { type: 'fire', weapon: 'base:snail-mail', angle: 0.75, power: 0.84, facing: 0 },
  ],
  'trading-places': [
    { type: 'fire', weapon: 'base:swap-slug', angle: 0.75, power: 0.66, facing: 0 },
  ],
  'rising-damp': [
    { type: 'move', facing: 0, ticks: 480, hop: 'jump' },
    { type: 'move', facing: 0, ticks: 480, hop: 'jump' },
    { type: 'move', facing: -1.571, ticks: 160, hop: 'jump' },
    { type: 'move', facing: -1.571, ticks: 200, hop: 'backflip' },
    { type: 'end' },
    { type: 'end' },
    { type: 'end' },
    { type: 'end' },
  ],
};
