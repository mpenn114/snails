import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { SnailAssets } from '../snail-assets.js';
import { SnailMesh } from '../snail-mesh.js';
import type { SnailView } from '../snail-view.js';
import { setGhost, setSolidMaterial } from './ghost.js';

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

  it('keeps a material changed while see-through for later', () => {
    const [old, next] = [new THREE.MeshBasicMaterial(), new THREE.MeshBasicMaterial()];
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), old);
    setGhost(mesh, true);
    setSolidMaterial(mesh, next);
    expect(mesh.material).not.toBe(next);
    setGhost(mesh, false);
    expect(mesh.material).toBe(next);
  });

  it('a see-through snail still animates, takes damage and changes shell', () => {
    const snail = new SnailMesh(0xff0000, new SnailAssets(), () => new THREE.Texture());
    const view = (over: Partial<SnailView>): SnailView =>
      ({
        id: 'a',
        teamId: 't',
        teamIndex: 0,
        name: 'A',
        colour: 0xff0000,
        position: { x: 0, y: 0, z: 0 },
        facing: 0,
        health: 100,
        maxHealth: 100,
        alive: true,
        isActive: false,
        ...over,
      }) as SnailView;
    const show = (v: SnailView): void => {
      snail.apply(v);
      snail.animate(0.1, v);
    };
    show(view({}));
    show(view({ ghost: true }));
    show(view({ ghost: true, health: 40 }));
    show(
      view({
        ghost: true,
        research: { look: { material: 'iron', attachments: [], glow: null } } as never,
      }),
    );
    show(view({ health: 40 }));
    snail.dispose();
  });
});
