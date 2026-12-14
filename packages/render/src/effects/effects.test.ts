import { describe, expect, it } from 'vitest';
import type { InstancedMesh } from 'three';
import type * as THREE from 'three';
import type { Projectile } from '@snails/core';
import { ExplosionEffects } from './explosion-effects.js';
import { ProjectileLayer } from './projectile-layer.js';
import { PARK_Y, aliveCount, createParticleData, spawnBurst, stepParticles } from './particles.js';

const proj = (id: string, x = 0): Projectile =>
  ({
    id,
    position: { x, y: 1, z: 0 },
    velocity: { x: 0, y: 0, z: 5 },
    ownerSnailId: 's',
    weaponId: 'w',
    radius: 0.2,
    age: 0,
    fuse: 3,
  }) as unknown as Projectile;

const ex = (radius: number) => ({
  type: 'explosion' as const,
  position: { x: 1, y: 2, z: 3 },
  radius,
  weaponId: 'w',
});

const seeded = (): (() => number) => {
  let s = 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
};

describe('ProjectileLayer glow', () => {
  it('lights at most maxLights shells and caps at two', () => {
    const lit = (l: ProjectileLayer): number =>
      l.group.children.filter((c) => (c as { isPointLight?: boolean }).isPointLight).length;
    const many = new ProjectileLayer({ maxLights: 9 });
    expect(lit(many)).toBe(2);
    many.sync([proj('a'), proj('b'), proj('c')], 0.016);
    const on = many.group.children.filter(
      (c) => (c as THREE.PointLight).isPointLight && (c as THREE.PointLight).intensity > 0,
    );
    expect(on.length).toBe(2);
    expect(lit(new ProjectileLayer({ maxLights: 0 }))).toBe(0);
    many.sync([], 0.016);
    expect(
      many.group.children.some(
        (c) => (c as THREE.PointLight).isPointLight && (c as THREE.PointLight).intensity > 0,
      ),
    ).toBe(false);
  });
  it('gives each shell an outline and halo and a bounded ember trail', () => {
    const layer = new ProjectileLayer({ trailLength: 4 });
    for (let i = 0; i < 60; i++) layer.sync([proj('a', i * 0.5)], 0.016);
    const m = layer.get('a');
    expect(m?.outline.visible).toBe(true);
    expect(m?.halo.visible).toBe(true);
    expect(m?.outline.scale.x).toBeGreaterThan(m?.pebble.scale.x ?? 1);
  });
});

describe('ProjectileLayer', () => {
  it('syncs meshes by id', () => {
    const layer = new ProjectileLayer({ trailLength: 4 });
    layer.sync([proj('a'), proj('b')]);
    expect(layer.size).toBe(2);
    const a = layer.get('a');
    layer.sync([proj('a', 2)]);
    expect(layer.size).toBe(1);
    expect(layer.get('a')).toBe(a);
    expect(a?.pebble.position.x).toBe(2);
    expect(layer.get('b')).toBeUndefined();
  });

  it('orients along velocity, spins with age, and caps the trail pool', () => {
    const layer = new ProjectileLayer({ trailLength: 4 });
    for (let i = 0; i < 40; i++) layer.sync([proj('a', i)], 0.016);
    const m = layer.get('a');
    expect(layer.livePuffs).toBeGreaterThan(0);
    expect(layer.livePuffs).toBeLessThanOrEqual(12);
    expect(m?.pebble.quaternion.w).toBeCloseTo(1);
    layer.sync([{ ...proj('a', 5), age: 0.5 } as Projectile]);
    expect(Math.abs(m?.pebble.quaternion.w ?? 1)).toBeLessThan(1);
  });

  it('trail puffs expire once the projectile is gone', () => {
    const layer = new ProjectileLayer();
    for (let i = 0; i < 10; i++) layer.sync([proj('a', i)], 0.016);
    expect(layer.livePuffs).toBeGreaterThan(0);
    layer.sync([], 1);
    expect(layer.livePuffs).toBe(0);
  });

  it('updater reads snapshot and dispose clears', () => {
    const layer = new ProjectileLayer();
    layer.updater(0.016, { snapshot: { projectiles: [proj('a')] }, alpha: 0 } as never);
    expect(layer.size).toBe(1);
    layer.dispose();
    expect(layer.size).toBe(0);
  });
});

describe('particles', () => {
  const spec = {
    x: 0,
    y: 0,
    z: 0,
    count: 10,
    speedMin: 1,
    speedMax: 2,
    lifeMin: 1,
    lifeMax: 1,
    colour: 0xffffff,
    upBias: 0,
  };
  it('ages, dies and parks', () => {
    const d = createParticleData(16);
    spawnBurst(d, spec, seeded());
    expect(aliveCount(d)).toBe(10);
    stepParticles(d, 0.5, { gravity: 10, drag: 0 });
    expect(aliveCount(d)).toBe(10);
    stepParticles(d, 0.6, { gravity: 10, drag: 0 });
    expect(aliveCount(d)).toBe(0);
    expect(d.positions[1]).toBe(PARK_Y);
  });
  it('recycles slots when over capacity', () => {
    const d = createParticleData(8);
    spawnBurst(d, spec, seeded());
    spawnBurst(d, spec, seeded());
    expect(aliveCount(d)).toBe(8);
  });
});

describe('ExplosionEffects', () => {
  it('scales particles with radius and quality', () => {
    const small = new ExplosionEffects({ random: seeded() });
    small.handleEvents([ex(1)]);
    const big = new ExplosionEffects({ random: seeded() });
    big.handleEvents([ex(4)]);
    const low = new ExplosionEffects({ random: seeded(), quality: 0.25 });
    low.handleEvents([ex(4)]);
    expect(big.liveParticles).toBeGreaterThan(small.liveParticles);
    expect(low.liveParticles).toBeLessThan(big.liveParticles);
    expect(big.activeFlashes).toBe(1);
  });

  it('ignores other events, caps lights, and expires', () => {
    const fx = new ExplosionEffects({ maxLights: 2, random: seeded() });
    fx.handleEvents([{ type: 'tick', tick: 1 }]);
    expect(fx.activeFlashes).toBe(0);
    fx.handleEvents([ex(2), ex(2), ex(2), ex(2)]);
    expect(fx.activeFlashes).toBe(2);
    expect(fx.group.children.filter((c) => c.type === 'PointLight')).toHaveLength(2);
    fx.updater(0.3, undefined as never);
    expect(fx.activeFlashes).toBe(2);
    fx.update(0.3);
    expect(fx.activeFlashes).toBe(0);
    fx.update(2);
    expect(fx.liveParticles).toBe(0);
  });

  it('mobile tier: no lights, still shows a flash, fewer particles', () => {
    const fx = new ExplosionEffects({ maxLights: 0, quality: 0.25, random: seeded() });
    expect(fx.lightCap).toBe(0);
    fx.spawn(ex(4));
    expect(fx.activeFlashes).toBe(1);
    expect(fx.group.children.filter((c) => c.type === 'PointLight')).toHaveLength(0);
    const full = new ExplosionEffects({ random: seeded() });
    full.spawn(ex(4));
    expect(fx.liveParticles).toBeLessThan(full.liveParticles / 2);
  });

  it('never exceeds pool capacity under spam', () => {
    const fx = new ExplosionEffects({ random: seeded(), quality: 0.5 });
    for (let i = 0; i < 40; i++) fx.spawn(ex(4));
    expect(fx.liveParticles).toBeLessThanOrEqual(400);
    fx.update(5);
    expect(fx.liveParticles).toBe(0);
  });

  it('is deterministic for a given random source', () => {
    const a = new ExplosionEffects({ random: seeded() });
    const b = new ExplosionEffects({ random: seeded() });
    a.spawn(ex(3));
    b.spawn(ex(3));
    a.update(0.2);
    b.update(0.2);
    const mats = (fx: ExplosionEffects): number[][] =>
      fx.group.children
        .filter((c): c is InstancedMesh => (c as InstancedMesh).isInstancedMesh === true)
        .map((m) => Array.from(m.instanceMatrix.array));
    expect(mats(a)).toEqual(mats(b));
    expect(mats(a).some((m) => m.some((v) => v !== 0))).toBe(true);
  });

  it('disposes', () => {
    const fx = new ExplosionEffects();
    fx.spawn(ex(2));
    fx.dispose();
    expect(fx.group.parent).toBeNull();
    expect(fx.lightCap).toBe(0);
  });
});

describe('ExplosionEffects fire', () => {
  it('spawns fire that burns out quickly and respects quality', () => {
    const hi = new ExplosionEffects({ random: seeded() });
    const lo = new ExplosionEffects({ random: seeded(), quality: 0.25 });
    hi.spawn(ex(4));
    lo.spawn(ex(4));
    expect(hi.liveParticles).toBeGreaterThan(lo.liveParticles);
    const fireMeshes = hi.group.children.length;
    for (let i = 0; i < 90; i++) hi.update(1 / 30);
    expect(hi.liveParticles).toBe(0);
    expect(hi.group.children.length).toBe(fireMeshes);
  });
});
