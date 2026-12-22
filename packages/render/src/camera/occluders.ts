import * as THREE from 'three';
import type { Occluder } from './viewpoint.js';

/** Instances smaller than this radius (grass, pebbles, petals) never block a shot. */
const MIN_RADIUS = 0.5;

/** Bounding spheres of the sizeable instanced scenery under `root`. */
export function collectOccluders(root: THREE.Object3D): Occluder[] {
  const out: Occluder[] = [];
  const m = new THREE.Matrix4();
  const c = new THREE.Vector3();
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!(o instanceof THREE.InstancedMesh) || !o.visible) return;
    const geo = o.geometry as THREE.BufferGeometry;
    if (!geo.boundingSphere) geo.computeBoundingSphere();
    const sphere = geo.boundingSphere;
    if (!sphere) return;
    for (let i = 0; i < o.count; i++) {
      o.getMatrixAt(i, m);
      m.premultiply(o.matrixWorld);
      // A bounding sphere overstates a thin prop, so shrink it a little.
      const r = sphere.radius * m.getMaxScaleOnAxis() * 0.8;
      if (r < MIN_RADIUS) continue;
      c.copy(sphere.center).applyMatrix4(m);
      out.push({ x: c.x, y: c.y, z: c.z, r });
    }
  });
  return out;
}
