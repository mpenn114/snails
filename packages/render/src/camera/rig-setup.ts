import type * as THREE from 'three';
import type { SdfGrid } from '@snails/core';
import { CameraRig, type CameraRigOptions } from './camera-rig.js';
import { Director } from './director.js';

/**
 * Whether motion should be calmed: an explicit zero shake scale, or, when the app says nothing
 * about shake, the system's reduced motion preference.
 */
export function wantsStillCamera(options: Partial<CameraRigOptions> = {}): boolean {
  if (options.shakeScale !== undefined) return options.shakeScale === 0;
  return globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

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
    director: new Director({
      reducedMotion: wantsStillCamera(extra),
      ...(extra.introSeconds ? { introSeconds: extra.introSeconds } : {}),
    }),
    ...(wantsStillCamera(extra) ? { shakeScale: 0 } : {}),
    ...extra,
  });
}
