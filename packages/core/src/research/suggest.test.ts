import { describe, expect, it } from 'vitest';
import type { GameState, Team } from '../state/types.js';
import { suggestResearch } from './suggest.js';
import type { TechnologyDefinition } from '../content/types.js';

const tech = (id: string, branch: string, cost: number): TechnologyDefinition =>
  ({
    id,
    branch,
    cost,
    tier: 1,
    prerequisites: [],
    effects: [],
  }) as unknown as TechnologyDefinition;
const techs = [
  tech('a', 'weaponry', 10),
  tech('b', 'weaponry', 12),
  tech('c', 'shell', 15),
  tech('d', 'utility', 999),
];
const registry = { get: (id: string) => techs.find((t) => t.id === id) };
const state = { research: 'on', winner: undefined } as unknown as GameState;
const team = (research: object): Team => ({ id: 't', researched: [], research }) as unknown as Team;
const ids = (research: object): string[] =>
  suggestResearch(state, team(research), techs, registry).map((t) => t.id);

describe('suggestResearch', () => {
  it('offers affordable techs, one per branch first', () => {
    expect(ids({ calcium: 30, queue: [], active: null })).toEqual(['a', 'c', 'b']);
  });

  it('stays quiet while something is queued or nothing is affordable', () => {
    expect(ids({ calcium: 30, queue: ['a'], active: null })).toEqual([]);
    expect(ids({ calcium: 30, queue: [], active: { techId: 'a' } })).toEqual([]);
    expect(ids({ calcium: 0, queue: [], active: null })).toEqual([]);
  });
});
