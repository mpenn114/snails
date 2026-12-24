import * as THREE from 'three';
import type { AreaInstance, MapObject, Projectile, ScheduledEffect } from '@snails/core';
import { AreaLayer } from './effects/area-layer.js';
import { CrateLayer } from './effects/crate-layer.js';
import { ObjectLayer } from './effects/object-layer.js';
import { ProjectileLayer } from './effects/projectile-layer.js';
import { ScheduledLayer } from './effects/scheduled-layer.js';
import { profiledWeapons } from './effects/weapon-vfx.js';
import { ghostSample } from './snail/ghost.js';
import type { FrameUpdater } from './render-loop.js';
import type { GameView } from './view.js';

/** Seconds after which the warm-up starts even if the scene is still being built. */
const MAX_WAIT = 6;

/** Wall-clock ms after which drawing is released whatever happened (stalled or lost loop). */
const HARD_LIMIT = 12_000;

const AT = { x: 0, y: -50, z: 0 };

/** Stand-in items that make each lazily built layer create its materials. */
function sampleLayers(): { group: THREE.Group; dispose: () => void } {
  const projectiles = new ProjectileLayer({ shadows: true });
  const shots = profiledWeapons().map(
    (weaponId, i) =>
      ({
        id: `warm-${i}`,
        weaponId,
        position: AT,
        velocity: AT,
        radius: 0.2,
        age: 0,
      }) as Projectile,
  );
  projectiles.sync(shots);
  const areas = new AreaLayer();
  areas.sync(
    ['puddle', 'goo', 'other'].map(
      (kind) => ({ id: kind, kind, position: AT, radius: 1, turnsLeft: 1 }) as AreaInstance,
    ),
  );
  const objects = new ObjectLayer();
  objects.sync(
    ['barrel', 'mushroom', 'mine'].map((kind) => ({ id: kind, kind, position: AT }) as MapObject),
  );
  const scheduled = new ScheduledLayer();
  const telegraph = { radius: 1, style: 'arrival' };
  scheduled.sync([
    { id: 'warm', groupId: 'warm', position: AT, telegraph } as unknown as ScheduledEffect,
  ]);
  const crates = new CrateLayer();
  crates.sync([{ id: 'warm', defId: 'warm', position: AT, grounded: false }] as never);
  const layers = [projectiles, areas, objects, scheduled, crates];
  const group = new THREE.Group();
  const ghost = ghostSample();
  group.add(...layers.map((l) => l.group), ghost);
  // The scene already holds every light; a sample's own would link a second set of programs.
  const lights: THREE.Object3D[] = [];
  group.traverse((o) => void ((o as THREE.Light).isLight && lights.push(o)));
  for (const light of lights) light.removeFromParent();
  return {
    group,
    dispose: () => {
      for (const l of layers) l.dispose();
      ghost.geometry.dispose();
    },
  };
}

/** Resolves when frames are drawn; `progress` (0..1) says how far loading has got. */
export type LoadTask = Promise<void> & { progress(): number };

/** Share of the loading bar taken by building the scene; compiling shaders is the rest. */
const BUILD_SHARE = 0.7;

/** A running warm-up: resolve `ready` before the first frame matters; dispose with the match. */
export interface Prewarm {
  updater: FrameUpdater;
  ready: LoadTask;
  dispose(): void;
}

/**
 * Compiles every shader a match can need before the first frame is drawn, so no explosion or
 * first shot stalls the screen. Rendering is held until the scene has been built (`isBuilt`) and
 * the programs are linked. The stand-in objects are kept (never shown) so their programs stay.
 */
export function createPrewarm(
  view: GameView,
  terrain: { idle: boolean; progress: number },
  props: { settled: boolean } | null = null,
): Prewarm {
  let waited = 0;
  let started = false;
  let samples: ReturnType<typeof sampleLayers> | null = null;
  const cancel = new AbortController();
  let done: () => void = () => undefined;
  let finished = false;
  const progress = (): number => {
    if (finished) return 1;
    return started ? BUILD_SHARE : terrain.progress * BUILD_SHARE;
  };
  const ready = Object.assign(new Promise<void>((resolve) => (done = resolve)), { progress });
  view.holdRendering?.(true);
  const finish = (): void => {
    // Once only: a late compile must not release the hold a newer match took on this view.
    if (finished) return;
    finished = true;
    clearTimeout(limit);
    view.holdRendering?.(false);
    done();
  };
  // Not the frame clock: a slow phone advances it far behind real time, a lost context not at all.
  const limit = setTimeout(finish, HARD_LIMIT);
  const compile = (): void => {
    if (!view.compile) return finish();
    try {
      samples = sampleLayers();
      void view.compile(samples.group, cancel.signal).then(finish, finish);
    } catch {
      finish();
    }
  };
  return {
    ready,
    updater: (dt, state) => {
      if (started || finished) return;
      waited += dt;
      if (waited < MAX_WAIT && !(state && terrain.idle && (props?.settled ?? true))) return;
      started = true;
      compile();
    },
    dispose: () => {
      cancel.abort();
      samples?.dispose();
      finish();
    },
  };
}
