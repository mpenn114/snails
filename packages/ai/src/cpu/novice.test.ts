import { describe, expect, it } from 'vitest';
import { createMatch, livingSnails, loadContentPacks, Rng } from '@snails/core';
import { basePack } from '@snails/content-base';
import { aiTerrainConfig } from '../sim-ai/types.js';
import type { AimMemory } from './accuracy.js';
import { noviceAim, tryShot } from './novice.js';
import { planWeaponShots } from './weapon-plan.js';
import { PERSONALITY_PROFILES } from './personalities.js';
import { DEFAULT_WEIGHTS } from '../targeting/weights.js';

const { registries } = loadContentPacks([basePack]);

/** A 1v1 opening with the first good shot the planner finds. */
function opening() {
  const match = createMatch({
    seed: 11,
    teams: ['a', 'b'].map((id) => ({ id, name: id, colour: '#123456' })),
    terrain: aiTerrainConfig('island', 6),
    weapons: registries.weapons.list(),
    statuses: registries.statuses.list(),
    areas: registries.areas.list(),
    crates: registries.crates.list(),
    technologies: registries.technologies.list(),
    winds: registries.winds.list(),
    settings: { snailsPerTeam: 3 },
  });
  for (let i = 0; i < 60; i++) match.sim.step();
  const { state } = match.sim;
  const snailId = state.turn.activeSnailId!;
  const shots = planWeaponShots(match, state.turn.activeTeamId!, {
    samples: 400,
    weights: DEFAULT_WEIGHTS,
    profile: PERSONALITY_PROFILES.aggressive,
  });
  const me = livingSnails(state).find((s) => s.id === snailId)!;
  const pick = shots.find((s) => tryShot(match, me.id, s.weaponId, s.aim).hurtsEnemy)!;
  return { match, snailId, pick };
}

const skill = { fresh: 1, gentleRounds: 3, noLedgeRounds: 0 };

describe('novice aim', () => {
  const { match, snailId, pick } = opening();
  const fire = (hit: number, memory: AimMemory) =>
    noviceAim({ match, snailId, pick, aim: pick.aim }, { ...skill, hit }, memory, new Rng(5));

  it('misses for real when the roll fails', () => {
    const aim = fire(0, new Map());
    expect(tryShot(match, snailId, pick.weaponId, aim).hurtsEnemy).toBe(false);
  });

  it('never hits the same snail twice running early on', () => {
    const memory: AimMemory = new Map();
    expect(tryShot(match, snailId, pick.weaponId, fire(1, memory)).hurtsEnemy).toBe(true);
    expect(tryShot(match, snailId, pick.weaponId, fire(1, memory)).hurtsEnemy).toBe(false);
    expect(tryShot(match, snailId, pick.weaponId, fire(1, memory)).hurtsEnemy).toBe(true);
  });
});
