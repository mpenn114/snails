import { SdfGrid } from '@snails/core';
import type * as THREE from 'three';
import { CameraRig, type CameraRigOptions } from './camera/camera-rig.js';

/** A private copy of the start terrain with no chunks marked dirty. */
export function cloneGrid(g: SdfGrid): SdfGrid {
  const c = new SdfGrid(g.nx, g.ny, g.nz, g.cellSize, 1, g.chunkSize);
  c.data.set(g.data);
  c.takeDirtyChunks();
  return c;
}

/** Camera rig framing the island (overview extent 0.8 x map span) with terrain-aware clamping. */
export function createRig(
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
    ...extra,
  });
}
