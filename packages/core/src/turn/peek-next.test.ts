import { describe, expect, it } from 'vitest';
import type { Team } from '../state/types.js';
import { peekNextActive } from './turn-phases.js';

const team = (id: string, cursor: number, alive: boolean[]): Team =>
  ({
    id,
    nextSnailIndex: cursor,
    snails: alive.map((a, i) => ({ id: `${id}${i}`, alive: a })),
  }) as unknown as Team;

describe('peekNextActive', () => {
  it('names the next living snail of the next team without moving its cursor', () => {
    const teams = [team('a', 1, [true, true]), team('b', 1, [true, false, true])];
    const state = { teams, turn: { activeTeamId: 'a' } };
    expect(peekNextActive(state)).toEqual({ teamId: 'b', snailId: 'b2' });
    expect(teams[1]!.nextSnailIndex).toBe(1);
  });

  it('skips wiped-out teams', () => {
    const teams = [team('a', 0, [true]), team('b', 0, [false]), team('c', 0, [true])];
    expect(peekNextActive({ teams, turn: { activeTeamId: 'a' } })?.snailId).toBe('c0');
  });
});
