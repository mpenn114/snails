import * as THREE from 'three';
import { PALETTE } from '../style/palette.js';

/** Triangles in the pebble (a jittered icosahedron). */
export const PEBBLE_TRIANGLES = 320;

/** Trail puff colour: `uiPaper` reads on grass, soil, water and sky (delta E well above 25). */
export const TRAIL_COLOUR = PALETTE.uiPaper;

/** Deterministic radial jitter in [1-amp, 1+amp] from a unit position (same point, same value). */
export function pebbleJitter(x: number, y: number, z: number, amp = 0.05): number {
  const h = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
  return 1 + amp * (2 * (h - Math.floor(h)) - 1);
}

/**
 * Builds the rounded low-poly shell (radius about 1): a subdivided icosphere (320 triangles,
 * flat-shaded so it still reads low-poly) stretched along +Z (the flight axis) into an egg, with
 * barely any jitter. `uiAccent` body faces, a `uiPaper` highlight on top and a hot paper nose
 * cap, as vertex colours. The layer adds a slightly emissive core and the halo on top.
 */
export function buildPebbleGeometry(): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1, 3);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const j = pebbleJitter(pos.getX(i), pos.getY(i), pos.getZ(i));
    const z = pos.getZ(i);
    const taper = z > 0 ? 1 - 0.18 * z : 1;
    pos.setXYZ(i, pos.getX(i) * j * 0.85 * taper, pos.getY(i) * j * 0.85 * taper, z * j * 1.25);
  }
  geo.computeVertexNormals();
  const colours = new Float32Array(pos.count * 3);
  const accent = new THREE.Color(PALETTE.uiAccent);
  const paper = new THREE.Color(PALETTE.uiPaper);
  const n = geo.getAttribute('normal') as THREE.BufferAttribute;
  for (let f = 0; f < pos.count; f += 3) {
    const c = n.getY(f) > 0.6 || n.getZ(f) > 0.9 ? paper : accent;
    for (let v = 0; v < 3; v++) c.toArray(colours, (f + v) * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  return geo;
}
