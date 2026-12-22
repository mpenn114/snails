import { describe, expect, it } from 'vitest';
import { loadContentPacks, runTrialSolution, type TrialAction } from '@snails/core';
import { basePack } from '../index.js';
import { trials } from './index.js';

const { registries } = loadContentPacks([basePack]);

/** Asserts that every trial of a chapter can be cleared with three stars. */
export function describeChapter(chapter: number, solutions: Record<string, TrialAction[]>): void {
  const list = trials.filter((t) => t.chapter === chapter);
  describe(`trials of chapter ${chapter}`, () => {
    it('has six, each with a script', () => {
      expect(list).toHaveLength(6);
      expect(Object.keys(solutions)).toEqual(list.map((t) => t.id));
    });

    it.each(list.map((t) => [t.id, t] as const))('%s clears with three stars', (id, def) => {
      const run = runTrialSolution(def, registries, solutions[id] ?? []);
      expect(run.result).toEqual({ status: 'won', stars: 3 });
    });
  });
}
