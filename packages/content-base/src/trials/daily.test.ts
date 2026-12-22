import { describe, expect, it } from 'vitest';
import { dailyTrial, loadContentPacks, runTrialSolution, trialStars } from '@snails/core';
import { basePack } from '../index.js';
import { trials } from './index.js';

const { registries } = loadContentPacks([basePack]);

describe('dailyTrial', () => {
  it('is deterministic and clearable for two weeks running', () => {
    for (let day = 1; day <= 14; day++) {
      const date = `2027-01-${String(day).padStart(2, '0')}`;
      const made = dailyTrial(date, registries);
      expect(dailyTrial(date, registries)).toEqual(made);
      const run = runTrialSolution(made.trial, registries, made.solution);
      expect(run.result).toEqual({ status: 'won', stars: 3 });
    }
  });

  it('varies what has to be done', () => {
    const kinds = new Set<string>();
    for (let day = 1; day <= 30; day++) {
      const date = `2027-06-${String(day).padStart(2, '0')}`;
      kinds.add(dailyTrial(date, registries).trial.objective.type);
    }
    expect([...kinds].sort()).toEqual(['destroy', 'drown', 'oneShot', 'reach']);
  }, 60_000);

  it('differs between days and rejects nonsense', () => {
    const a = dailyTrial('2027-03-01', registries).trial;
    const b = dailyTrial('2027-03-02', registries).trial;
    expect(a.targets).not.toEqual(b.targets);
    expect(() => dailyTrial('tomorrow', registries)).toThrow(/bad date/);
  });
});

describe('trial stars', () => {
  it('counts shots against the par', () => {
    const def = trials.find((t) => t.par.metric === 'shots')!;
    const progress = { shots: def.par.three, turns: 1, dead: [], drowned: [], deadBeforeShot: 0 };
    const none = { teams: [] } as never;
    expect(trialStars(def, none, progress)).toBe(3);
    expect(trialStars(def, none, { ...progress, shots: 99 })).toBe(1);
  });
});
