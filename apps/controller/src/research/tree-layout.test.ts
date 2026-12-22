import { describe, expect, it } from 'vitest';
import { technologies } from '@snails/content-base';
import { buildResearchModel, calciumIncome } from './research-model';
import { layoutBranch } from './tree-layout';

const model = buildResearchModel({
  setting: 'on',
  entry: {
    id: 'A',
    research: {
      calcium: 0,
      queue: [],
      active: null,
      damageCalciumThisTurn: 0,
      roundsSinceDamage: 0,
    },
  },
  techs: technologies,
});

describe('layoutBranch', () => {
  it('places every tech once, never two on the same spot, with links going down', () => {
    let total = 0;
    for (const column of model?.columns ?? []) {
      const { nodes, links } = layoutBranch(column);
      total += nodes.length;
      expect(new Set(nodes.map((n) => `${n.x}:${n.row}`)).size).toBe(nodes.length);
      for (const l of links) expect(l.to.row).toBeGreaterThan(l.from.row);
    }
    expect(total).toBe(technologies.length);
  });

  it('adds tech bonuses to the turn income', () => {
    const byId = new Map(technologies.map((t) => [t.id, t]));
    expect(calciumIncome(['egg-hunt'], byId)).toBe(calciumIncome([], byId) + 5);
  });
});
