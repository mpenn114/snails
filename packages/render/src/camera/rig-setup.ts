import type * as THREE from 'three';
import type { SdfGrid } from '@snails/core';
import { CameraRig, type CameraRigOptions } from './camera-rig.js';
import { Director } from './director.js';

/**
 * Camera rig for a match: director-driven follow mode, an overview that frames the island (0.8 x
 * map span) and terrain-aware clamping.
 */
export function createMatchRig(
  camera: THREE.PerspectiveCamera,
  grid: SdfGrid,
  extra: Partial<CameraRigOptions> = {},
): CameraRig {
  const ws = grid.worldSize();
  return new CameraRig(camera, {
    mode: 'follow',
    shot: { kind: 'overview', rate: 0.05, extent: Math.max(ws.x, ws.z) * 0.8 },
    bounds: { min: { x: -20, y: 0, z: -20 }, max: { x: ws.x + 20, y: ws.y + 40, z: ws.z + 20 } },
    sdf: (x, y, z) => grid.sampleLinear({ x, y, z }),
    director: new Director({ reducedMotion: extra.shakeScale === 0 }),
    ...extra,
  });
}
