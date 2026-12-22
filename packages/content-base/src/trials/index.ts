import { TrialSchema, type TrialDefinition } from '@snails/core';
import { chapter1 } from './chapter1.js';
import { chapter2 } from './chapter2.js';
import { chapter3 } from './chapter3.js';
import { chapter4 } from './chapter4.js';

/** The solo chapters in play order. */
export const trialChapters: readonly { chapter: number; title: string; blurb: string }[] = [
  { chapter: 1, title: 'First Slime', blurb: 'Aim, arc, wind and counting your rocks.' },
  { chapter: 2, title: 'Splash Zone', blurb: 'Pushes, pulls, barrels and puddles.' },
  { chapter: 3, title: 'Shell Skills', blurb: 'Hops, post, swaps and rising water.' },
  { chapter: 4, title: 'Grand Gastropod', blurb: 'Everything at once, nothing to spare.' },
];

/** Every solo trial, parsed and validated, in play order. */
export const trials: readonly TrialDefinition[] = [
  ...chapter1,
  ...chapter2,
  ...chapter3,
  ...chapter4,
].map((t) => TrialSchema.parse(t));
