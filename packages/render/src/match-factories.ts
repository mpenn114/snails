import * as THREE from 'three';
import { SdfGrid } from '@snails/core';
import type { SimEvent, TerrainStyle } from '@snails/core';
import { ExplosionEffects } from './effects/explosion-effects.js';
import { gridGroundSampler, groundColoursFor } from './effects/ground-sampler.js';
import { ProjectileLayer } from './effects/projectile-layer.js';
import { SplashEffects } from './effects/splash-effects.js';
import { StrandEffects } from './effects/strand-effects.js';
import { createWindParticles, type WindParticles } from './environment/wind-particles.js';
import type { ModelLoader } from './props/model-loader.js';
import { PropLayer } from './props/prop-layer.js';
import type { TierProfile } from './quality.js';
import type { GameView } from './view.js';

/** Wind mote count at particleScale 1. */
const WIND_PARTICLE_BASE_COUNT = 600;

type Random = (() => number) | undefined;
const seeded = (random: Random): { random?: () => number } => (random ? { random } : {});

/** A private copy of a grid with no dirty chunks. */
export function cloneGrid(g: SdfGrid): SdfGrid {
  const c = new SdfGrid(g.nx, g.ny, g.nz, g.cellSize, 1, g.chunkSize);
  c.data.set(g.data);
  c.takeDirtyChunks();
  return c;
}

/** Strand effects (ropes and slime). */
export function makeStrands(quality: number, random: Random): StrandEffects {
  return new StrandEffects({ quality, ...seeded(random) });
}

/** The projectile layer for a tier. */
export function makeProjectiles(q: TierProfile): ProjectileLayer {
  return new ProjectileLayer({
    shadows: q.shadows,
    quality: q.particleScale,
    maxLights: Math.min(1, q.maxDynamicLights),
  });
}

/** The explosion effects for a tier, following the map's ground and colours. */
export function makeExplosions(
  q: TierProfile,
  grid: SdfGrid,
  style: TerrainStyle,
  random: Random,
): ExplosionEffects {
  return new ExplosionEffects({
    quality: q.particleScale,
    maxLights: q.maxDynamicLights,
    ground: gridGroundSampler(grid),
    colours: groundColoursFor(style),
    ...seeded(random),
  });
}

/** Wind motes drifting over the map. */
export function makeWind(grid: SdfGrid, particleScale: number, random: Random): WindParticles {
  const ws = grid.worldSize();
  return createWindParticles({
    bounds: { min: new THREE.Vector3(0, 0, 0), max: new THREE.Vector3(ws.x, ws.y, ws.z) },
    count: Math.round(WIND_PARTICLE_BASE_COUNT * particleScale),
    ...seeded(random),
  });
}

/** Water splashes, also teaching the water surface about the terrain. */
export function makeSplashes(
  view: GameView,
  source: SdfGrid,
  waterLevel: number,
  random: Random,
): SplashEffects {
  view.water?.setTerrain(source);
  return new SplashEffects({
    level: waterLevel,
    quality: view.quality.particleScale,
    ...seeded(random),
  });
}

/** The cosmetic prop layer, or null when no model URL prefix is configured. */
export function makeProps(
  grid: SdfGrid,
  waterLevel: number,
  q: TierProfile,
  style: TerrainStyle,
  baseUrl: string | undefined,
  loader: () => ModelLoader,
): PropLayer | null {
  const { propCount: count, shadows } = q;
  if (!baseUrl || count <= 0) return null;
  return new PropLayer({
    grid,
    waterLevel,
    count,
    baseUrl,
    loader: loader(),
    shadows,
    garden: style,
  });
}

/** Leaves a scorch mark under every explosion, when the terrain material keeps them. */
export function scorchBlasts(
  scorch: { add(x: number, y: number, z: number, radius: number): void } | undefined,
  events: readonly SimEvent[],
): void {
  if (!scorch) return;
  for (const e of events) {
    if (e.type === 'explosion') scorch.add(e.position.x, e.position.y, e.position.z, e.radius);
  }
}
