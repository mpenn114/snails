import { createMatch, loadContentPacks, scoreHill } from '@snails/core';
import { basePack } from '@snails/content-base';
import { describe, expect, it } from 'vitest';
import { runAiMatch } from '../sim-ai/run-match.js';
import { inHill, marchToHill } from './hill.js';

const { registries } = loadContentPacks([basePack]);

describe('CPU on the hill', () => {
  it('marches towards the zone, and a snail standing in it scores', () => {
    const match = createMatch({
      seed: 3,
      teams: ['a', 'b'].map((id) => ({ id, name: id, colour: '#f00' })),
      weapons: registries.weapons.list(),
      settings: { mode: 'kingOfTheHill', snailsPerTeam: 1 },
    });
    const { state } = match.sim;
    const teamId = state.turn.activeTeamId!;
    const snail = state.teams.find((t) => t.id === teamId)!.snails[0]!;
    const hill = state.hill!;
    const far = (p: { x: number; z: number }): number =>
      Math.hypot(p.x - hill.position.x, p.z - hill.position.z);
    const plan = marchToHill(match, teamId, snail, 24);
    if (plan) expect(far(plan.end)).toBeLessThan(far(snail.position));
    snail.position = { ...hill.position };
    expect(inHill(match, snail.position)).toBe(true);
    scoreHill(state, teamId, () => undefined);
    expect(hill.scores[teamId]).toBeGreaterThan(0);
    expect(marchToHill(match, teamId, snail, 24)).toBeNull();
  });

  it('scores within 3 rounds between two CPUs', () => {
    for (const seed of [1, 2, 3]) {
      let points = 0;
      runAiMatch({
        registries,
        seed,
        style: 'island',
        teams: [
          { difficulty: 'regular', personality: 'aggressive' },
          { difficulty: 'regular', personality: 'opportunist' },
        ],
        snailsPerTeam: 3,
        turnCap: 6,
        settings: { mode: 'kingOfTheHill' },
        onEvent: (e) => {
          if (e.type === 'hillScored') points += e.points;
        },
      });
      expect(points, `seed ${seed}`).toBeGreaterThan(0);
    }
  }, 120_000);
});
