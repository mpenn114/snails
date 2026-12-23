import type { TechnologyDefinition } from '@snails/core';

/** Iron Plating: -20% blast damage and +10 max health. */
export const ironPlating = {
  id: 'iron-plating',
  name: 'Iron Plating',
  branch: 'shell',
  tier: 2,
  cost: 35,
  researchTurns: 2,
  prerequisites: ['calcified-shell'],
  description: 'Iron shell: -10% blast damage, +5 max health.',
  effects: [
    { type: 'modifyStat', stat: 'blastDamageTaken', op: 'mul', value: 0.9 },
    { type: 'modifyStat', stat: 'maxHealth', op: 'add', value: 5 },
  ],
  visual: { shellMaterial: 'iron', attachments: ['plating-light'] },
} satisfies TechnologyDefinition;
