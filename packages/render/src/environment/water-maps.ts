/** Textures the water shader reads: terrain height + distance to shore, and ripple noise. */
import * as THREE from 'three';
import type { OriginalHeightMap } from '../terrain/original-height.js';

/** Distance (m) stored for columns with no shore at all. */
const FAR = 60;

/** Metres from each column to the nearest column above `level` (two-pass chamfer transform). */
export function shoreDistance(map: OriginalHeightMap, level: number, cell: number): Float32Array {
  const { width: w, depth: d, heights } = map;
  const dist = new Float32Array(w * d);
  for (let i = 0; i < dist.length; i++) dist[i] = (heights[i] as number) > level ? 0 : FAR;
  const relax = (x: number, z: number, dx: number, dz: number): void => {
    const nx = x + dx;
    const nz = z + dz;
    if (nx < 0 || nz < 0 || nx >= w || nz >= d) return;
    const step = dx !== 0 && dz !== 0 ? cell * Math.SQRT2 : cell;
    const i = z * w + x;
    dist[i] = Math.min(dist[i] as number, (dist[nz * w + nx] as number) + step);
  };
  for (let z = 0; z < d; z++) {
    for (let x = 0; x < w; x++) {
      for (const [dx, dz] of [
        [-1, 0],
        [0, -1],
        [-1, -1],
        [1, -1],
      ] as const)
        relax(x, z, dx, dz);
    }
  }
  for (let z = d - 1; z >= 0; z--) {
    for (let x = w - 1; x >= 0; x--) {
      for (const [dx, dz] of [
        [1, 0],
        [0, 1],
        [1, 1],
        [-1, 1],
      ] as const)
        relax(x, z, dx, dz);
    }
  }
  return dist;
}

/** Half-float RG texture: R = terrain height (m), G = distance to shore (m). */
export function createWaterMapTexture(
  map: OriginalHeightMap,
  level: number,
  cell: number,
): THREE.DataTexture {
  const dist = shoreDistance(map, level, cell);
  const data = new Uint16Array(map.heights.length * 2);
  for (let i = 0; i < map.heights.length; i++) {
    data[i * 2] = THREE.DataUtils.toHalfFloat(map.heights[i] as number);
    data[i * 2 + 1] = THREE.DataUtils.toHalfFloat(dist[i] as number);
  }
  const tex = new THREE.DataTexture(
    data,
    map.width,
    map.depth,
    THREE.RGFormat,
    THREE.HalfFloatType,
  );
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/** Tileable value noise: R = height, G and B = x and y slope (0.5 = flat). */
export function createNoiseTexture(size = 256): THREE.DataTexture {
  const height = new Float32Array(size * size);
  const hash = (x: number, y: number): number => {
    const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return v - Math.floor(v);
  };
  for (const [cells, amp] of [
    [8, 0.55],
    [16, 0.3],
    [32, 0.15],
  ] as const) {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const px = (x / size) * cells;
        const py = (y / size) * cells;
        const x0 = Math.floor(px);
        const y0 = Math.floor(py);
        const fx = (px - x0) ** 2 * (3 - 2 * (px - x0));
        const fy = (py - y0) ** 2 * (3 - 2 * (py - y0));
        const at = (i: number, j: number): number => hash((x0 + i) % cells, (y0 + j) % cells);
        const top = at(0, 0) + (at(1, 0) - at(0, 0)) * fx;
        const bot = at(0, 1) + (at(1, 1) - at(0, 1)) * fx;
        height[y * size + x]! += (top + (bot - top) * fy) * amp;
      }
    }
  }
  const data = new Uint8Array(size * size * 4);
  const at = (x: number, y: number): number =>
    height[((y + size) % size) * size + ((x + size) % size)] as number;
  const byte = (v: number): number => Math.round(Math.min(1, Math.max(0, v)) * 255);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      data[i] = byte(at(x, y));
      data[i + 1] = byte(0.5 + (at(x + 1, y) - at(x - 1, y)) * 6);
      data[i + 2] = byte(0.5 + (at(x, y + 1) - at(x, y - 1)) * 6);
      data[i + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}
