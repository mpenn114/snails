/** Code-built scenery for dry and underground maps: succulents, cactus, twigs, crystals. */
import * as THREE from 'three';
import { blade, merge, part, stem } from './geometry-kit.js';

const TAU = Math.PI * 2;

/** A rosette succulent with plump pointed leaves in two rings and pink tips. */
export function succulent(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const rings: [number, number, number, number][] = [
    [8, 0.75, 1.25, 0x6fa88a],
    [6, 0.55, 0.8, 0x86bd98],
    [4, 0.36, 0.35, 0xa8d3a4],
  ];
  rings.forEach(([count, len, tilt, colour], r) => {
    for (let i = 0; i < count; i++) {
      const g = new THREE.ConeGeometry(0.17, len, 5);
      g.translate(0, len / 2, 0);
      const paint = (p: THREE.Vector3): number => (p.y > len * 0.3 ? 0xd48a92 : colour);
      const leaf = part(g, paint, { scale: [1, 1, 0.55] });
      leaf.rotateX(tilt);
      leaf.rotateY(((i + r * 0.5) / count) * TAU);
      parts.push(leaf);
    }
  });
  return merge(parts);
}

/** A ribbed barrel cactus with a flower. */
export function cactus(): THREE.BufferGeometry {
  const body = new THREE.SphereGeometry(0.55, 20, 12);
  const pos = body.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const a = Math.atan2(pos.getZ(i), pos.getX(i));
    const k = 1 + 0.12 * Math.cos(a * 10);
    pos.setXYZ(i, pos.getX(i) * k, pos.getY(i) * 1.25, pos.getZ(i) * k);
  }
  const rib = (p: THREE.Vector3): number =>
    Math.cos(Math.atan2(p.z, p.x) * 10) > 0.3 ? 0x6fa352 : 0x52833f;
  const parts = [part(body, rib, { at: [0, 0.55, 0] })];
  for (let i = 0; i < 7; i++) {
    parts.push(blade(0.26, 0.11, 0.1, 0xf0719a, { at: [0, 1.24, 0], rot: [0, (i / 7) * TAU, 0] }));
  }
  parts.push(part(new THREE.IcosahedronGeometry(0.08, 0), 0xffd54a, { at: [0, 1.3, 0] }));
  return merge(parts);
}

/** A dry forked twig. */
export function dryTwig(): THREE.BufferGeometry {
  const wood = 0x8a6248;
  return merge([
    stem(
      [
        [-0.8, 0.06, 0],
        [-0.1, 0.14, 0.05],
        [0.5, 0.3, -0.05],
        [0.9, 0.7, 0],
      ],
      0.09,
      0.025,
      wood,
    ),
    stem(
      [
        [-0.1, 0.14, 0.05],
        [0.1, 0.55, 0.3],
        [0.08, 0.85, 0.42],
      ],
      0.05,
      0.015,
      wood,
    ),
    stem(
      [
        [0.5, 0.3, -0.05],
        [0.72, 0.36, -0.45],
      ],
      0.04,
      0.012,
      wood,
    ),
  ]);
}

/** A cluster of hexagonal crystals. */
export function crystals(main: number, light: number): THREE.BufferGeometry {
  const shards: [number, number, number, number, number][] = [
    [0, 0, 1.5, 0.22, 0],
    [0.32, 0.1, 0.95, 0.15, -0.45],
    [-0.3, 0.14, 0.8, 0.14, 0.5],
    [0.05, -0.34, 0.65, 0.12, 0.2],
    [-0.12, 0.38, 0.45, 0.1, -0.2],
  ];
  return merge(
    shards.map(([x, z, h, r, tilt], i) => {
      const body = new THREE.CylinderGeometry(r * 0.85, r, h, 6);
      body.translate(0, h / 2, 0);
      const tip = new THREE.ConeGeometry(r * 0.85, r * 1.7, 6);
      tip.translate(0, h + r * 0.85, 0);
      const crystal = merge([
        part(body, (p) => (p.x > 0 ? light : main)),
        part(tip, (p) => (p.z > 0 ? 0xffffff : light)),
      ]);
      crystal.rotateZ(tilt);
      crystal.rotateY(i * 0.9);
      crystal.translate(x, -0.05, z);
      return crystal;
    }),
  );
}
