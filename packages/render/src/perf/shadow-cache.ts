import type * as THREE from 'three';

/** With cached shadows the map is also redrawn this often, for props that fall or are removed. */
export const CACHED_REFRESH_FRAMES = 60;
/** Ground remeshes (craters, detail levels) redraw it no more often than this. */
export const MIN_REDRAW_FRAMES = 15;

/** Changes whenever ground is remeshed or a prop or object appears or goes. */
export function staticSignature(terrain: THREE.Object3D, effects: THREE.Object3D): number {
  let sum = 0;
  const add = (o: THREE.Object3D): void => {
    const geometry = (o as THREE.Mesh).geometry as THREE.BufferGeometry | undefined;
    sum += geometry ? geometry.id : 1;
  };
  terrain.traverse(add);
  // Only map objects: particles under `effects` come and go every frame.
  sum += effects.getObjectByName('objects')?.children.length ?? 0;
  return sum;
}

/**
 * Snails and shots move every frame, so they would leave stale shadows in a cached map; snails
 * keep their soft contact shadow.
 */
export function dropMovingCasters(entities: THREE.Object3D, effects: THREE.Object3D): void {
  const drop = (o: THREE.Object3D): void => void (o.castShadow = false);
  entities.getObjectByName('snails')?.traverse(drop);
  effects.getObjectByName('projectiles')?.traverse(drop);
}

/** What the shadow schedule reads of a view. */
export interface ShadowScene {
  quality: { shadows: boolean; staticShadows: boolean };
  roots: { terrain: THREE.Object3D; entities: THREE.Object3D; effects: THREE.Object3D };
}

/**
 * Decides, before each frame, whether the shadow map is drawn again. Tiers with static shadows
 * redraw on change; the others redraw every `every` frames.
 */
export function createShadowSchedule(
  view: ShadowScene,
  shadowMap: { autoUpdate: boolean; needsUpdate: boolean },
): (every: number) => void {
  let frame = 0;
  let drawn = -1;
  let at = 0;
  return (every) => {
    if (!view.quality.shadows) return;
    shadowMap.autoUpdate = false;
    const { terrain, entities, effects } = view.roots;
    let due: boolean;
    if (view.quality.staticShadows) {
      const next = staticSignature(terrain, effects);
      const since = frame - at;
      due =
        drawn === -1 ||
        since >= CACHED_REFRESH_FRAMES * every ||
        (next !== drawn && since >= MIN_REDRAW_FRAMES * every);
      if (due) {
        drawn = next;
        at = frame;
        dropMovingCasters(entities, effects);
      }
    } else due = frame % every === 0;
    if (due) shadowMap.needsUpdate = true;
    frame++;
  };
}
