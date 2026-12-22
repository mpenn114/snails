import * as THREE from 'three';
import type { AreaInstance, MapObject, Projectile, ScheduledEffect } from '@snails/core';
import { AreaLayer } from './effects/area-layer.js';
import { CrateLayer } from './effects/crate-layer.js';
import { ObjectLayer } from './effects/object-layer.js';
import { ProjectileLayer } from './effects/projectile-layer.js';
import { ScheduledLayer } from './effects/scheduled-layer.js';
import { profiledWeapons } from './effects/weapon-vfx.js';
import type { FrameUpdater } from './render-loop.js';
import type { GameView } from './view.js';

/** Seconds after which the warm-up starts even if the scene is still being built. */
const MAX_WAIT = 6;

const AT = { x: 0, y: -50, z: 0 };

/** Stand-in items that make each lazily built layer create its materials. */
function sampleLayers(terrain: THREE.Material): { group: THREE.Group; dispose: () => void } {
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
  const box = new THREE.BoxGeometry(0.1, 0.1, 0.1);
  const sprite = new THREE.SpriteMaterial({ transparent: true, depthTest: false });
  const ground = new THREE.Mesh(box, terrain);
  ground.receiveShadow = true;
  const layers = [projectiles, areas, objects, scheduled, crates];
  const group = new THREE.Group();
  group.add(...layers.map((l) => l.group), ground, new THREE.Sprite(sprite));
  return {
    group,
    dispose: () => {
      for (const l of layers) l.dispose();
      box.dispose();
      sprite.dispose();
    },
  };
}

/** A running warm-up: resolve `ready` before the first frame matters; dispose with the match. */
export interface Prewarm {
  updater: FrameUpdater;
  ready: Promise<void>;
  dispose(): void;
}

/**
 * Compiles every shader a match can need before the first frame is drawn, so no explosion or
 * first shot stalls the screen. Rendering is held until the scene has been built (`isBuilt`) and
 * the programs are linked. The stand-in objects are kept (never shown) so their programs stay.
 */
export function createPrewarm(
  view: GameView,
  terrain: THREE.Material,
  isBuilt: () => boolean,
): Prewarm {
  let waited = 0;
  let started = false;
  let samples: ReturnType<typeof sampleLayers> | null = null;
  let disposed = false;
  let done: () => void = () => undefined;
  const ready = new Promise<void>((resolve) => (done = resolve));
  view.holdRendering?.(true);
  const finish = (): void => {
    view.holdRendering?.(false);
    done();
  };
  return {
    ready,
    updater: (dt, state) => {
      if (started || disposed) return;
      waited += dt;
      if (waited < MAX_WAIT && !(state && isBuilt())) return;
      started = true;
      if (!view.compile) return finish();
      samples = sampleLayers(terrain);
      void view.compile(samples.group).then(finish, finish);
    },
    dispose: () => {
      disposed = true;
      samples?.dispose();
      finish();
    },
  };
}
