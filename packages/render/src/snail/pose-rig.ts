/** Writes a body pose, a face and a mood onto the rig transforms. */
import * as THREE from 'three';
import type { SnailAssets } from '../snail-assets.js';
import { HEAD_PIVOT } from './body-shape.js';
import type { Mood } from './mood.js';
import type { SnailRig } from './rig.js';
import type { BodyPose } from './snail-anim.js';
import type { ExpressionPose } from './snail-expression.js';

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

/** Everything a frame's pose is built from. */
export interface RigFrame {
  time: number;
  pose: BodyPose;
  face: ExpressionPose;
  mood: Mood;
  roll: number;
  wave: { phase: number; weight: number };
}

const euler = new THREE.Euler(0, 0, 0, 'YZX');
const matrix = new THREE.Matrix4();

/** Turns and offsets the head group and the matching body uniforms. */
export function poseHead(rig: SnailRig, yaw: number, pitch: number, x: number, y: number): void {
  // Positive yaw turns towards +Z, positive pitch lifts the face.
  euler.set(0, -yaw, pitch);
  rig.head.rotation.copy(euler);
  rig.head.position.set(HEAD_PIVOT[0] + x, HEAD_PIVOT[1] + y, HEAD_PIVOT[2]);
  rig.uniforms.uHeadRot.value.setFromMatrix4(matrix.makeRotationFromEuler(euler));
  rig.uniforms.uHeadOff.value.set(x, y, 0);
}

function poseEye(rig: SnailRig, assets: SnailAssets, i: 0 | 1, f: RigFrame): void {
  const { face, mood, pose } = f;
  const sign = i === 0 ? 1 : -1;
  const stalk = rig.stalks[i];
  const lag = Math.sin(f.time * 2.1 + i * 1.9) * 0.035;
  // Droop barely bends and only shortens a touch, so the eyes never look detached.
  const bend = Math.min(0.3, pose.stalkTilt + face.droop * 0.1);
  stalk.rotation.z = -bend + mood.headPitch * 0.15 + lag;
  stalk.rotation.x = sign * (pose.stalkSway - 0.22 * face.droop) + lag * 0.6;
  const wide = 1 - 0.3 * face.retract;
  const height = 1 - 0.5 * face.retract - 0.08 * face.droop + 0.14 * face.stretch;
  stalk.scale.set(wide, height, wide);
  const closed = clamp01(Math.max(face.lid[i], mood.lid));
  // Rest: the lid sits over the back top of the eyeball; closed it covers the front.
  const lid = rig.lids[i];
  const shut = closed > 0.4 ? assets.parts.lidShut : assets.parts.lid;
  if (lid.geometry !== shut) lid.geometry = shut;
  lid.rotation.z = 0.5 - closed * (0.5 + Math.PI / 2);
  const lower = rig.lowerLids[i];
  lower.visible = face.happy > 0.05;
  lower.rotation.z = Math.PI - 0.9 + 0.8 * face.happy;
  const eye = rig.eyes[i];
  eye.scale.setScalar(1 + 0.14 * face.stretch + 0.07 * (1 - mood.pupil));
  const spin = f.time * 11 + i * Math.PI;
  const iris = rig.pupils[i];
  iris.rotation.set(
    0,
    -(mood.gazeYaw + 0.52 * sign + face.dizzy * 0.45 * Math.cos(spin)),
    mood.gazePitch + face.dizzy * 0.45 * Math.sin(spin),
  );
  const s = Math.max(0.6, Math.min(face.pupil, mood.pupil));
  iris.scale.set(1, 1, 1);
  // Shrinking the iris happens on the cap, not the eyeball, so scale about the view axis.
  iris.scale.set(1, 0.4 + 0.6 * s, 0.4 + 0.6 * s);
  iris.position.x = (1 - s) * 0.1;
}

/** Applies a frame to the rig; the mouth geometry swaps only when the shape changes. */
export function poseRig(rig: SnailRig, assets: SnailAssets, f: RigFrame): void {
  const { pose, face, mood } = f;
  const shake = mood.tremble * Math.sin(f.time * 47);
  const sq = mood.squash;
  rig.squash.scale.set(
    pose.scaleX * (1 - sq * 0.5),
    pose.scaleY * (1 + sq),
    pose.scaleZ * (1 - sq * 0.5),
  );
  rig.squash.position.set(shake * 0.4, pose.lift + mood.hop, 0);
  rig.squash.rotation.z = pose.lean;
  rig.squash.rotation.y = shake;
  rig.squash.rotation.x = f.roll;
  rig.shell.rotation.z = pose.shellRock + shake * 0.8;
  poseHead(rig, mood.headYaw, mood.headPitch, mood.headX, mood.headY);
  rig.uniforms.uWavePhase.value = -f.wave.phase;
  rig.uniforms.uWaveAmp.value = 0.012 + 0.1 * f.wave.weight;
  poseEye(rig, assets, 0, f);
  poseEye(rig, assets, 1, f);
  const shape = assets.mouth(mood.mouth);
  if (rig.mouth.geometry !== shape) rig.mouth.geometry = shape;
  rig.stars.visible = face.dizzy > 0.05;
  rig.stars.rotation.y = f.time * 4;
  rig.stars.scale.setScalar(Math.min(1, face.dizzy * 2));
}
