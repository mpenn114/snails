import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CloudPuffs, PUFF_KIND } from './cloud-puffs.js';

/** Sum of the screen area (full screens) of the puff quads seen from 10 m. */
function covered(budget: number): number {
  const puffs = new CloudPuffs(40, budget);
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 100);
  camera.position.z = 10;
  camera.updateMatrixWorld();
  puffs.viewFrom(camera);
  for (let i = 0; i < 40; i++) {
    const still = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, drag: 0, gravity: 0 };
    const look = { colour: 0xffffff, alpha: 1, kind: PUFF_KIND.smoke, life: 2 };
    puffs.emit({ ...still, ...look, from: 4, to: 4 }, 0.5);
  }
  puffs.advance(0.1);
  const geometry = (puffs.mesh as THREE.Mesh<THREE.InstancedBufferGeometry>).geometry;
  const shape = geometry.getAttribute('aShape');
  const [x, y] = [camera.projectionMatrix.elements[0]!, camera.projectionMatrix.elements[5]!];
  let area = 0;
  for (let i = 0; i < geometry.instanceCount; i++) {
    const s = shape.getX(i) / 10;
    area += Math.min(1, s * x) * Math.min(1, s * y);
  }
  puffs.dispose();
  return area;
}

describe('puff screen budget', () => {
  it('shrinks puffs so their quads stay within the budget', () => {
    expect(covered(Infinity)).toBeGreaterThan(5);
    expect(covered(1.7)).toBeLessThanOrEqual(1.71);
  });
});
