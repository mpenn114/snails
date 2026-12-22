import * as THREE from 'three';
import type { MapObjectKind } from '@snails/core';
import { compose, spikes, type Part } from './gadget-geometry.js';

/*
 * Models of the map objects, centred on their sim position and sized to their collision sphere
 * (barrel 0.5 m, mushroom 0.75 m, mine 0.3 m).
 */

/** Pufferball barrel: hooped wooden keg with a spiky pufferball bulging out of the top. */
function barrel(): THREE.BufferGeometry {
  const hoop = (y: number): Part => ({
    geo: new THREE.TorusGeometry(0.42, 0.045, 4, 12),
    colour: 0x3b3440,
    turn: [Math.PI / 2, 0, 0],
    at: [0, y, 0],
  });
  const puff: Part = {
    geo: new THREE.IcosahedronGeometry(0.3, 1),
    colour: 0xf2b33d,
    at: [0, 0.45, 0],
  };
  const quills = spikes(0.3, 0.16, 14, 0xd9432f);
  for (const q of quills) q.at = [0, 0.45, 0];
  return compose([
    { geo: new THREE.CylinderGeometry(0.36, 0.36, 0.86, 12), colour: 0xa86a34, at: [0, -0.07, 0] },
    { geo: new THREE.CylinderGeometry(0.43, 0.43, 0.4, 12), colour: 0xc4823f, at: [0, -0.07, 0] },
    hoop(0.2),
    hoop(-0.34),
    puff,
    ...quills,
  ]);
}

/** Bouncy mushroom: pale stem and a broad red cap with cream spots. */
function mushroom(): THREE.BufferGeometry {
  const spots: Part[] = [
    [0, 0.5, 0],
    [0.5, 0.34, 0.15],
    [-0.45, 0.33, 0.3],
    [0.05, 0.3, -0.55],
    [-0.15, 0.3, 0.55],
  ].map(([x = 0, y = 0, z = 0]) => ({
    geo: new THREE.IcosahedronGeometry(0.14, 0),
    colour: 0xfff1d6,
    scale: [1, 0.55, 1],
    at: [x, y, z],
  }));
  return compose([
    { geo: new THREE.CylinderGeometry(0.22, 0.34, 0.9, 10), colour: 0xf4e3c1, at: [0, -0.3, 0] },
    {
      geo: new THREE.SphereGeometry(0.85, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2),
      colour: 0xe0453a,
      scale: [1, 0.65, 1],
      at: [0, -0.05, 0],
    },
    {
      geo: new THREE.CircleGeometry(0.85, 16),
      colour: 0xe9c99a,
      turn: [Math.PI / 2, 0, 0],
      at: [0, -0.05, 0],
    },
    ...spots,
  ]);
}

/** Seed pod mine: a squat thorned pod. The warning light is a separate mesh. */
function mine(): THREE.BufferGeometry {
  return compose([
    {
      geo: new THREE.IcosahedronGeometry(0.3, 1),
      colour: 0x6b4a26,
      scale: [1, 0.75, 1],
      at: [0, -0.07, 0],
    },
    ...spikes(0.26, 0.16, 10, 0x3d2812),
  ]);
}

/** Geometry per object kind. */
export const OBJECT_MODELS: Readonly<Record<MapObjectKind, () => THREE.BufferGeometry>> = {
  barrel,
  mushroom,
  mine,
};
