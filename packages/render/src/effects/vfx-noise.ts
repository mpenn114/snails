import * as THREE from 'three';

/** Edge length of the shared VFX noise texture. */
const SIZE = 64;

/** Deterministic lattice value in [0,1) for integer cell (x, y) of channel `c`. */
function hash(x: number, y: number, c: number): number {
  let h = Math.imul(x + c * 57, 374761393) ^ Math.imul(y + c * 131, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Tileable value noise with `cells` lattice cells across the texture. */
function value(u: number, v: number, cells: number, c: number): number {
  const x = u * cells;
  const y = v * cells;
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = x - xi;
  const fy = y - yi;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const at = (i: number, j: number): number => hash((xi + i) % cells, (yi + j) % cells, c);
  const a = at(0, 0) + (at(1, 0) - at(0, 0)) * sx;
  const b = at(0, 1) + (at(1, 1) - at(0, 1)) * sx;
  return a + (b - a) * sy;
}

/** RGBA noise bytes: R/G are two independent billows (2 octaves), B fine grain. */
export function noiseData(size = SIZE): Uint8Array<ArrayBuffer> {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const k = (y * size + x) * 4;
      data[k] = Math.round((value(u, v, 4, 0) * 0.68 + value(u, v, 9, 1) * 0.32) * 255);
      data[k + 1] = Math.round((value(u, v, 6, 2) * 0.62 + value(u, v, 13, 3) * 0.38) * 255);
      data[k + 2] = Math.round(value(u, v, 16, 4) * 255);
      data[k + 3] = 255;
    }
  }
  return data;
}

/** Creates the repeating noise texture used by the VFX shaders. Caller disposes it. */
export function createNoiseTexture(): THREE.DataTexture {
  const tex = new THREE.DataTexture(noiseData(), SIZE, SIZE, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}
