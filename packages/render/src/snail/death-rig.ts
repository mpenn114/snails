import type * as THREE from 'three';
import { HEAD_PIVOT } from './body-shape.js';
import { deathPose, type DeathState, type FloatOffset } from './death-sequence.js';
import { poseHead } from './pose-rig.js';
import type { SnailRig } from './rig.js';

/**
 * Poses the rig for a death state: during the sequence the body shrinks and slides out of the
 * shell with cross eyes; once dead only the shell remains. Alive restores the parts.
 */
export function poseDeathRig(rig: SnailRig, state: DeathState): void {
  const dead = state.phase === 'dead';
  const pose = deathPose(state.progress);
  const live = state.phase === 'alive';
  const s = live ? 1 : pose.bodyScale;
  const slide = live ? 0 : pose.slide;
  rig.body.visible = !dead;
  rig.body.scale.setScalar(Math.max(s, 1e-4));
  rig.body.position.x = slide;
  poseHead(rig, 0, 0, 0, 0);
  rig.head.visible = !dead;
  rig.head.scale.setScalar(Math.max(s, 1e-4));
  rig.head.position.set(HEAD_PIVOT[0] * s + slide, HEAD_PIVOT[1] * s, 0);
  for (const i of [0, 1] as const) {
    rig.crosses[i].visible = pose.xEyes;
    rig.pupils[i].visible = !pose.xEyes;
    rig.lowerLids[i].visible = false;
    (rig.lids[i] as THREE.Mesh).visible = !pose.xEyes;
  }
  rig.stars.visible = false;
}

/** Applies (or clears, with `null`) the drowned-shell float offset on the body group. */
export function applyFloat(
  bodyGroup: THREE.Object3D,
  squash: THREE.Object3D,
  off: FloatOffset | null,
): void {
  bodyGroup.position.set(off?.dx ?? 0, off?.y ?? 0, off?.dz ?? 0);
  squash.rotation.x = off?.roll ?? 0;
}
