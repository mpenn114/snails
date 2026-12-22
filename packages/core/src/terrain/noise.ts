import type { Rng } from '../rng.js';

/** Seeded lattice value noise with a permutation table. Output is roughly in [-1, 1]. */
export class ValueNoise {
  private readonly perm = new Uint8Array(512);
  private readonly vals = new Float32Array(256);

  /** Builds the permutation table and lattice values from the rng (consumes rng state). */
  constructor(rng: Rng) {
    const p = Array.from({ length: 256 }, (_, i) => i);
    for (let i = 255; i > 0; i--) {
      const j = rng.int(0, i);
      const t = p[i] as number;
      p[i] = p[j] as number;
      p[j] = t;
    }
    for (let i = 0; i < 512; i++) this.perm[i] = p[i & 255] as number;
    for (let i = 0; i < 256; i++) this.vals[i] = rng.range(-1, 1);
  }

  /** Lattice row along x at integer (y, z), blended by `u`. */
  private row(xi: number, y: number, z: number, u: number): number {
    const p = this.perm;
    const yz = y & 255;
    const zz = z & 255;
    const a = this.vals[p[(p[(p[xi & 255] as number) + yz] as number) + zz] as number] as number;
    const b = this.vals[
      p[(p[(p[(xi + 1) & 255] as number) + yz] as number) + zz] as number
    ] as number;
    return a + (b - a) * u;
  }

  /** Smooth 3D noise at a point. */
  noise3(x: number, y: number, z: number): number {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const zi = Math.floor(z);
    const tx = x - xi;
    const ty = y - yi;
    const tz = z - zi;
    const u = tx * tx * (3 - 2 * tx);
    const v = ty * ty * (3 - 2 * ty);
    const w = tz * tz * (3 - 2 * tz);
    const a = this.row(xi, yi, zi, u);
    const b = this.row(xi, yi + 1, zi, u);
    const c = this.row(xi, yi, zi + 1, u);
    const d = this.row(xi, yi + 1, zi + 1, u);
    const near = a + (b - a) * v;
    return near + (c + (d - c) * v - near) * w;
  }

  /** Smooth 2D noise at a point: `noise3(x, 0, z)`, which only needs the y = 0 plane. */
  noise2(x: number, z: number): number {
    const xi = Math.floor(x);
    const zi = Math.floor(z);
    const tx = x - xi;
    const tz = z - zi;
    const u = tx * tx * (3 - 2 * tx);
    const a = this.row(xi, 0, zi, u);
    return a + (this.row(xi, 0, zi + 1, u) - a) * (tz * tz * (3 - 2 * tz));
  }

  /** 2D fractal Brownian motion, normalised to roughly [-1, 1]. */
  fbm2(x: number, z: number, octaves: number): number {
    let sum = 0;
    let amp = 1;
    let norm = 0;
    let f = 1;
    for (let o = 0; o < octaves; o++) {
      sum += amp * this.noise2(x * f + o * 17.3, z * f - o * 9.1);
      norm += amp;
      amp *= 0.5;
      f *= 2;
    }
    return sum / norm;
  }

  /** 3D fractal Brownian motion, normalised to roughly [-1, 1]. */
  fbm3(x: number, y: number, z: number, octaves: number): number {
    let sum = 0;
    let amp = 1;
    let norm = 0;
    let f = 1;
    for (let o = 0; o < octaves; o++) {
      sum += amp * this.noise3(x * f + o * 17.3, y * f + o * 5.7, z * f - o * 9.1);
      norm += amp;
      amp *= 0.5;
      f *= 2;
    }
    return sum / norm;
  }
}
