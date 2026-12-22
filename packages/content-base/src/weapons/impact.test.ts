import { describe, expect, it } from 'vitest';
import {
  createTrialMatch,
  blastEffect,
  loadContentPacks,
  runTrialSolution,
  TrialSchema,
  type TrialDefinition,
} from '@snails/core';
import { basePack } from '../index.js';

const { registries } = loadContentPacks([basePack]);
const BASH = 'base:shell-bash';

/** Flat ground with the sea beyond `edge`; a victim at `x`, the attacker a body behind. */
function arena(x: number, edge: number): TrialDefinition {
  return TrialSchema.parse({
    id: 'bash',
    chapter: 1,
    title: 'Bash',
    brief: 'Bash.',
    hint: 'Bash.',
    seed: 1,
    arena: {
      length: 32,
      profile: [
        [0, -2.5],
        [2, 4],
        [edge, 4],
        [edge + 0.5, -2.5],
        [32, -2.5],
      ],
    },
    player: { x: x - 1.2, z: 7 },
    targets: [{ x, z: 7, health: 100 }],
    loadout: { [BASH]: 1 },
    objective: { type: 'drown' },
    par: { metric: 'shots', three: 1, two: 2 },
    maxTurns: 3,
  });
}

function bash(def: TrialDefinition) {
  const run = runTrialSolution(def, registries, [
    { type: 'fire', weapon: BASH, angle: 0, power: 1, facing: 0 },
  ]);
  return run.match.sim.state.teams[1]!.snails[0]!;
}

describe('Shell Bash', () => {
  it('sends a snail at least 3.5 m on the flat', () => {
    const victim = bash(arena(10, 28));
    expect(victim.position.x - 10).toBeGreaterThanOrEqual(3.5);
  });

  it('puts a snail over a ledge a snail length away', () => {
    expect(bash(arena(14, 15.5)).alive).toBe(false);
  });

  it('starts from a settled world', () => {
    expect(createTrialMatch(arena(10, 28), registries).sim.state.teams).toHaveLength(2);
  });
});

describe('direct hits', () => {
  it('a touch deals the full damage of every offensive blast', () => {
    for (const w of registries.weapons.list()) {
      for (const e of w.effects) {
        if (e.type !== 'damage') continue;
        const spec = { ...e, knockback: e.knockback ?? 0, falloff: e.falloff ?? 'linear' };
        const touch = { x: 0.5 + w.launch.projectileRadius, y: 0, z: 0 };
        expect(blastEffect(spec, touch, { x: 0, y: 0, z: 0 }).damage, w.id).toBe(e.maxDamage);
      }
    }
  });

  it('three pebbles kill a fresh snail', () => {
    const pebble = registries.weapons.get('base:pebble-toss');
    const e = pebble?.effects.find((x) => x.type === 'damage');
    expect(e?.type === 'damage' && e.maxDamage).toBe(40);
  });
});
