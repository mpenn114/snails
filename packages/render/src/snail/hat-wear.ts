/** Puts hats on rigs and animates their moving bits. */
import * as THREE from 'three';
import type { SnailAssets } from '../snail-assets.js';
import type { HatId } from './hats/index.js';
import type { SnailRig } from './rig.js';

/** Swaps the hat on a rig (no-op when already worn). */
export function wearHat(rig: SnailRig, assets: SnailAssets, id: HatId): void {
  if (rig.hatId === id) return;
  const casting = rig.body.castShadow;
  rig.hatId = id;
  rig.hat.clear();
  const model = assets.hat(id);
  rig.hat.scale.setScalar(model.scale);
  const body = new THREE.Mesh(model.body, assets.hatMat);
  body.name = 'hat-body';
  body.castShadow = casting;
  body.userData.floats = model.floats === true;
  rig.hat.add(body);
  if (model.spinner) {
    const spinner = new THREE.Mesh(model.spinner, assets.hatMat);
    spinner.name = 'hat-spinner';
    spinner.position.y = model.spinnerY ?? 0;
    rig.hat.add(spinner);
  }
}

/** Spins propellers and bobs halos. */
export function updateHat(rig: SnailRig, dt: number, time: number): void {
  for (const part of rig.hat.children) {
    if (part.name === 'hat-spinner') part.rotation.y += dt * 9;
    else if (part.userData.floats) part.position.y = 0.035 * Math.sin(time * 2.4);
  }
}
