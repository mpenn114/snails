import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { setGhost } from './ghost.js';

describe('see-through snails', () => {
  it('swaps materials and gives them back', () => {
    const solid = new THREE.MeshBasicMaterial();
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), solid);
    const root = new THREE.Group().add(mesh);
    setGhost(root, true);
    setGhost(root, true);
    expect((mesh.material as THREE.Material).transparent).toBe(true);
    setGhost(root, false);
    expect(mesh.material).toBe(solid);
  });
});
