/** Builds one snail's mesh hierarchy (body, shell, head with face, eyes and hat). */
import * as THREE from 'three';
import type { SnailAssets } from '../snail-assets.js';
import { HEAD_PIVOT } from './body-shape.js';
import { EYE_OFFSETS, STALK_ROOTS, shellSeat } from './body-geometry.js';
import { createBodyMaterial, makeBodyUniforms, type BodyUniforms } from './body-material.js';
import type { HatId } from './hats/index.js';

/** Named animation hooks of a snail. */
export interface SnailRig {
  /** Scaled for squash and stretch; origin on the sole, holds everything. */
  squash: THREE.Group;
  /** Head pivot (stalks, mouth, hat); mirrors the body shader's head transform. */
  head: THREE.Group;
  /** Stalk pivots (rotate to droop, tilt or retract); index 0 is +Z, 1 is -Z. */
  stalks: [THREE.Group, THREE.Group];
  /** Eye pivots at the eyeball centres. */
  eyes: [THREE.Group, THREE.Group];
  /** Iris meshes; rotate them to look around. */
  pupils: [THREE.Mesh, THREE.Mesh];
  /** Upper eyelids; rotation.z sweeps them over the eyeball. */
  lids: [THREE.Mesh, THREE.Mesh];
  /** Lower eyelids, shown for happy eyes. */
  lowerLids: [THREE.Mesh, THREE.Mesh];
  /** Knocked-out cross eyes (death). */
  crosses: [THREE.Mesh, THREE.Mesh];
  /** Stars circling a dizzy head. */
  stars: THREE.Mesh;
  /** Mouth; its geometry is swapped per expression. */
  mouth: THREE.Mesh;
  /** Hat holder on the head. */
  hat: THREE.Group;
  /** Shell mesh. */
  shell: THREE.Mesh;
  /** Body mesh. */
  body: THREE.Mesh;
  /** Body deform uniforms. */
  uniforms: BodyUniforms;
  /** The hat currently worn. */
  hatId: HatId | null;
}

/** Where a hat sits (body space) and how far it tips back. */
export const HAT_ANCHOR: readonly [number, number, number] = [0.48, 0.875, 0];
const HAT_TILT = 0.17;
/** Hats are drawn a touch oversized so they read on a TV. */
const HAT_SCALE = 1.22;

function mesh(name: string, g: THREE.BufferGeometry, m: THREE.Material): THREE.Mesh {
  const out = new THREE.Mesh(g, m);
  out.name = name;
  return out;
}

interface Stalk {
  pivot: THREE.Group;
  eye: THREE.Group;
  pupil: THREE.Mesh;
  lid: THREE.Mesh;
  lower: THREE.Mesh;
  cross: THREE.Mesh;
}

function buildStalkRig(a: SnailAssets, side: 0 | 1): Stalk {
  const name = side === 0 ? 'left' : 'right';
  const pivot = new THREE.Group();
  pivot.name = `stalk-${name}`;
  const [rx, ry, rz] = STALK_ROOTS[side]!;
  pivot.position.set(rx - HEAD_PIVOT[0], ry - HEAD_PIVOT[1], rz - HEAD_PIVOT[2]);
  pivot.add(mesh(`stalk-mesh-${name}`, a.parts.stalks[side], a.eyeMat));
  const eye = new THREE.Group();
  eye.name = `eye-${name}`;
  eye.position.set(...(EYE_OFFSETS[side] as [number, number, number]));
  const pupil = mesh(`pupil-${name}`, a.parts.pupil, a.irisMat);
  const lid = mesh(`lid-${name}`, a.parts.lid, a.eyeMat);
  const lower = mesh(`lid-low-${name}`, a.parts.lid, a.eyeMat);
  lower.visible = false;
  const cross = mesh(`cross-${name}`, a.cross, a.irisMat);
  cross.visible = false;
  eye.add(pupil, lid, lower, cross);
  pivot.add(eye);
  return { pivot, eye, pupil, lid, lower, cross };
}

/**
 * Builds the rig for one snail.
 *
 * @param a - Shared assets.
 * @param shell - The shell mesh (already given its material).
 * @param seed - Shell shape seed.
 */
export function buildRig(a: SnailAssets, shell: THREE.Mesh, seed: number): SnailRig {
  const squash = new THREE.Group();
  squash.name = 'squash';
  const uniforms = makeBodyUniforms();
  const body = mesh('snail-body', a.body, createBodyMaterial(a.tier, uniforms));
  body.frustumCulled = false;
  const seat = shellSeat(a.shellGeometry(seed).boundingBox as THREE.Box3);
  shell.name = 'snail-shell';
  shell.scale.setScalar(seat.scale);
  shell.position.set(...seat.position);
  const head = new THREE.Group();
  head.name = 'head';
  head.position.set(...(HEAD_PIVOT as [number, number, number]));
  const left = buildStalkRig(a, 0);
  const right = buildStalkRig(a, 1);
  const mouth = mesh('mouth', a.mouth('smile'), a.mouthMat);
  const hat = new THREE.Group();
  hat.name = 'hat';
  hat.position.set(
    HAT_ANCHOR[0] - HEAD_PIVOT[0],
    HAT_ANCHOR[1] - HEAD_PIVOT[1],
    HAT_ANCHOR[2] - HEAD_PIVOT[2],
  );
  hat.rotation.z = HAT_TILT;
  hat.scale.setScalar(HAT_SCALE);
  mouth.position.set(-HEAD_PIVOT[0], -HEAD_PIVOT[1], -HEAD_PIVOT[2]);
  const mouthHolder = new THREE.Group();
  mouthHolder.add(mouth);
  const stars = mesh('dizzy-stars', a.stars, a.starMat);
  stars.position.set(0.14, 1.2, 0);
  stars.visible = false;
  head.add(left.pivot, right.pivot, mouthHolder, hat, stars);
  squash.add(body, shell, head);
  const pair = <K extends keyof Stalk>(k: K): [Stalk[K], Stalk[K]] => [left[k], right[k]];
  return {
    squash,
    head,
    stalks: pair('pivot'),
    eyes: pair('eye'),
    pupils: pair('pupil'),
    lids: pair('lid'),
    lowerLids: pair('lower'),
    crosses: pair('cross'),
    stars,
    mouth,
    hat,
    shell,
    body,
    uniforms,
    hatId: null,
  };
}
