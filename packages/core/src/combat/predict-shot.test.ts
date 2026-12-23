import { describe, expect, it } from 'vitest';
import type { WeaponDefinition } from '../content/types.js';
import { createProjectileSystem, spawnProjectile } from '../physics/projectile-system.js';
import { makeTestCtx } from '../sim/test-ctx.js';
import { PEBBLE } from '../sim/test-match.js';
import { FIXED_DT } from '../sim/types.js';
import { computeLaunch } from './combat.js';
import { predictHits, predictShot } from './predict-shot.js';

const WIND = { strength: 4, direction: 1.2 };

/** Flies the shot through the real projectile system and returns where it was hit. */
function simulate(weapon: WeaponDefinition, facing: number, angle: number, power: number) {
  const { ctx, events } = makeTestCtx();
  ctx.state.wind = { ...WIND };
  const snail = ctx.state.teams[0]!.snails[0]!;
  const shot = computeLaunch(snail.position, facing, { angle, power }, weapon.launch);
  spawnProjectile(ctx.state, {
    ...shot,
    ownerSnailId: snail.id,
    weaponId: weapon.id,
    radius: weapon.launch.projectileRadius,
  });
  const system = createProjectileSystem();
  for (let i = 0; i < 2000 && ctx.state.projectiles.length > 0; i++) {
    system({ ...ctx, dt: FIXED_DT });
  }
  const hit = events.find((e) => e.type === 'projectileHit');
  const predicted = predictShot(
    { terrain: ctx.terrain, state: ctx.state, wind: ctx.state.wind },
    { snailId: snail.id, position: snail.position, facing, aim: { angle, power }, weapon },
  );
  return { hit, predicted };
}

describe('predictShot', () => {
  it.each([
    [0, 0.6, 0.5],
    [0.4, 1.1, 0.45],
    [-0.3, 0.2, 0.9],
  ])('lands where the simulation lands (facing %f, angle %f, power %f)', (f, a, pw) => {
    const { hit, predicted } = simulate(PEBBLE, f, a, pw);
    expect(hit?.type).toBe('projectileHit');
    if (hit?.type !== 'projectileHit') return;
    expect(predicted.impact).not.toBeNull();
    expect(predicted.impact!.x).toBeCloseTo(hit.position.x, 6);
    expect(predicted.impact!.y).toBeCloseTo(hit.position.y, 6);
    expect(predicted.impact!.z).toBeCloseTo(hit.position.z, 6);
  });

  it('reports a direct hit on a snail and the damage it would take', () => {
    const { ctx } = makeTestCtx();
    const [a, b] = [ctx.state.teams[0]!.snails[0]!, ctx.state.teams[1]!.snails[0]!];
    const out = predictShot(
      { terrain: ctx.terrain, state: ctx.state, wind: { strength: 0, direction: 0 } },
      {
        snailId: a.id,
        position: a.position,
        facing: 0,
        aim: { angle: 0.3, power: 0.5 },
        weapon: PEBBLE,
      },
    );
    expect(out.snailId).toBe(b.id);
    const hits = predictHits(PEBBLE, out.impact!, [a, b], a.id);
    expect(hits[0]).toMatchObject({ snailId: b.id });
    expect(hits[0]!.damage).toBeGreaterThan(20);
  });
});
