import type { TechnologyDefinition } from '@snails/core';

/** Calcified Shell: +15 max health. Max and current health rise together, so it also heals 15 now. */
export const calcifiedShell = {
  id: 'calcified-shell',
  name: 'Calcified Shell',
  branch: 'shell',
  tier: 1,
  cost: 25,
  researchTurns: 1,
  prerequisites: [],
  description: 'The shell calcifies: +10 max health, healing 10 now.',
  effects: [{ type: 'modifyStat', stat: 'maxHealth', op: 'add', value: 10 }],
  visual: { shellMaterial: 'calcified' },
} satisfies TechnologyDefinition;
