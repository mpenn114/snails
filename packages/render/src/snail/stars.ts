/** Little stars that circle a dizzy snail's head. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Three stars on a circle of radius 0.34 m, centred on the origin. */
export function buildStars(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i / 10) * Math.PI * 2;
    const r = i % 2 === 0 ? 0.085 : 0.038;
    if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const parts = [0, 1, 2].map((i) => {
    const a = (i / 3) * Math.PI * 2;
    const g = new THREE.ExtrudeGeometry(shape, { depth: 0.025, bevelEnabled: false });
    g.rotateY(a + Math.PI / 2);
    g.translate(Math.cos(a) * 0.34, 0, -Math.sin(a) * 0.34);
    return g;
  });
  const out = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!out) throw new Error('star merge failed');
  return out;
}
