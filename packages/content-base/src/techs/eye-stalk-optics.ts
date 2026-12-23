import type { TechnologyDefinition } from '@snails/core';

/** Eye Stalk Optics (docs/technology-research.md): Aiming shows the first stretch of the shot. */
export const eyeStalkOptics: TechnologyDefinition = {
  id: 'eye-stalk-optics',
  name: 'Eye Stalk Optics',
  branch: 'utility',
  tier: 1,
  cost: 20,
  researchTurns: 1,
  prerequisites: [],
  description: "Aiming shows the first stretch of your shot's path, with wind. Unlocks Dew Whirl.",
  effects: [
    { type: 'unlockWeapon', weaponId: 'base:dew-whirl' },
    {
      type: 'setFlag',
      flag: 'fullAimPreview',
    },
  ],
  visual: { attachments: ['eye-stalks'] },
};
