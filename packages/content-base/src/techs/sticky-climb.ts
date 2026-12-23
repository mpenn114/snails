import type { TechnologyDefinition } from '@snails/core';

/** Sticky Climb (docs/technology-research.md): crawl up sheer walls (past 90 degrees; base 75). */
export const stickyClimb: TechnologyDefinition = {
  id: 'sticky-climb',
  name: 'Sticky Climb',
  branch: 'mobility',
  tier: 1,
  cost: 25,
  researchTurns: 1,
  prerequisites: [],
  description: 'Crawl straight up sheer walls.',
  effects: [
    {
      type: 'modifyStat',
      stat: 'maxClimbDegrees',
      op: 'add',
      value: 30,
    },
  ],
};
