import { MATERIAL_ROCK as MATERIAL_ROCKImport } from '../materials.js';
import type { Rng } from '../../rng.js';
import type { ValueNoise } from '../noise.js';
import {
  buildTunnel,
  tunnelCarve as tunnelCarveImport,
  wobblyPath,
  type Tunnel,
} from './features.js';
import { SEA_DEPTH } from './island.js';
import { extraFeatures, smoothstep as smoothImport } from './shared.js';
import type { StyleConfig, StyleField, TerrainStyleImpl } from './types.js';

// Bound locally: test transforms turn every use of an import into a getter call, and these are
// used once or more per cell.
const MATERIAL_ROCK = MATERIAL_ROCKImport;
const tunnelCarve = tunnelCarveImport;
const smooth = smoothImport;

/** Metres kept free below the grid ceiling. */
const CEILING_MARGIN = 4;
/** Height of one terrace level (m). */
const TERRACE = 3.8;
/** Height of the coastal plain above the water (m): the lowest terrace. */
const PLAIN = 1.6;
/** Share of each level's footprint that is bank; the rest is flat shelf. */
const BANK = 0.4;
/** Ramps (gentle ways up) around each level of a peak. */
const RAMPS = 3;
/** Tunnel radius (m). */
const TUNNEL_RADIUS = 1.9;

interface Peak {
  x: number;
  z: number;
  /** Footprint radius (cells). */
  r: number;
  /** Height above the coastal plain (m). */
  h: number;
  /** Bearing of the first ramp (radians). */
  ramp: number;
}

/** Two peaks (a big and a smaller one) in cell units, leaving a saddle between them. */
function makePeaks(c: StyleConfig, rng: Rng): Peak[] {
  const cx = (c.nx - 1) / 2;
  const cz = (c.nz - 1) / 2;
  const half = Math.min(c.nx, c.nz) / 2;
  const a = rng.range(0, Math.PI * 2);
  const h1 = rng.range(12, 12.8);
  const d = half * rng.range(0.42, 0.5);
  const peaks: Peak[] = [
    {
      x: cx - Math.cos(a) * d * 0.45,
      z: cz - Math.sin(a) * d * 0.45,
      r: half * 0.85,
      h: h1,
      ramp: rng.range(0, Math.PI * 2),
    },
    {
      x: cx + Math.cos(a) * d,
      z: cz + Math.sin(a) * d,
      r: half * 0.6,
      h: h1 * rng.range(0.68, 0.74),
      ramp: rng.range(0, Math.PI * 2),
    },
  ];
  // Bigger maps get more, lower peaks on a ring around the centre.
  for (let i = 0, n = extraFeatures(c.nx, c.nz, 3); i < n; i++) {
    const b = a + Math.PI * 0.6 + (i * Math.PI * 2) / Math.max(1, n) + rng.range(-0.3, 0.3);
    const dist = half * rng.range(0.5, 0.58);
    peaks.push({
      x: cx + Math.cos(b) * dist,
      z: cz + Math.sin(b) * dist,
      r: half * rng.range(0.32, 0.4),
      h: h1 * rng.range(0.55, 0.7),
      ramp: rng.range(0, Math.PI * 2),
    });
  }
  return peaks;
}

/**
 * Broad shelves joined by banks a snail can climb (about 65 degrees), except on the ramps around
 * `bearing`, where the slope stays as gentle as the hill underneath. `e` is metres above water.
 */
function terrace(e: number, bearing: number): number {
  const f = (e - PLAIN) / TERRACE;
  if (f <= 0) return e;
  const i = Math.floor(f);
  const stepped = PLAIN + (i + smooth(1 - BANK, 1, f - i)) * TERRACE;
  // Each level turns its ramps by a third of a turn, so the way up winds round the hill.
  const ramp = smooth(0.2, 0.7, Math.cos(RAMPS * bearing + i * 2.1));
  return stepped + (e - stepped) * ramp;
}

/** Surface height (m) before the column cache. */
function rawHeight(c: StyleConfig, noise: ValueNoise, peaks: Peak[], x: number, z: number): number {
  const hf = c.cellSize * c.hillFrequency;
  const half = Math.min(c.nx, c.nz) / 2;
  const warp = 0.09 * noise.fbm2(x * hf * 0.9 + 40, z * hf * 0.9 - 7, 2);
  const d = Math.hypot((x - (c.nx - 1) / 2) / half, (z - (c.nz - 1) / 2) / half);
  // Bays and headlands, but always a ring of sea at the map edge.
  const coast = 0.3 * noise.fbm2(x * hf * 1.6 - 31, z * hf * 1.6 + 17, 2);
  const land = c.islandFalloff ? Math.min(smooth(0.88, 0.72, d + coast), smooth(0.97, 0.9, d)) : 1;
  const sea = c.waterLevel - SEA_DEPTH;
  let mt = 0;
  let bearing = 0;
  for (const p of peaks) {
    const q = 1 - Math.hypot(x - p.x, z - p.z) / p.r + 1.2 * warp;
    const h = p.h * Math.min(1, Math.max(0, q * 1.15));
    if (h > mt) {
      mt = h;
      bearing = Math.atan2(z - p.z, x - p.x) - p.ramp;
    }
  }
  const lumps = 0.7 * noise.fbm2(x * hf * 1.9 + 70, z * hf * 1.9, 2);
  const e = Math.max(0.8, PLAIN + mt + lumps);
  const cap = c.ny * c.cellSize - CEILING_MARGIN;
  const top = Math.min(cap, c.waterLevel + terrace(e, bearing));
  return sea + land * (top - sea);
}

/** Builds the surface height cache (m) of all columns, row-major (z * nx + x). */
function heightCache(c: StyleConfig, noise: ValueNoise, peaks: Peak[]): Float32Array {
  const out = new Float32Array(c.nx * c.nz);
  for (let z = 0; z < c.nz; z++) {
    for (let x = 0; x < c.nx; x++) out[z * c.nx + x] = rawHeight(c, noise, peaks, x, z);
  }
  return out;
}

/** Bores a tunnel straight through a peak along `angle`, opening on the surface at both ends. */
function boreTunnel(c: StyleConfig, H: Float32Array, p: Peak, angle: number, rng: Rng): Tunnel {
  const cs = c.cellSize;
  const floor = c.waterLevel + rng.range(1.9, 2.4);
  const ground = (x: number, z: number): number => {
    const ix = Math.min(c.nx - 1, Math.max(0, Math.round(x)));
    const iz = Math.min(c.nz - 1, Math.max(0, Math.round(z)));
    return H[iz * c.nx + ix] as number;
  };
  const ends = [0, 1].map((side) => {
    const a = angle + side * Math.PI + rng.range(-0.25, 0.25);
    let r = 2;
    // Walk outward until the ground drops to the tunnel floor, then step a little outside.
    while (r < c.nx + c.nz) {
      const x = p.x + Math.cos(a) * r;
      const z = p.z + Math.sin(a) * r;
      const out = x < 3 || z < 3 || x > c.nx - 4 || z > c.nz - 4;
      if (out || ground(x, z) <= floor + 0.2) break;
      r += 0.5;
    }
    r += 2.5;
    return {
      x: (p.x + Math.cos(a) * r) * cs,
      y: floor + TUNNEL_RADIUS - 0.2,
      z: (p.z + Math.sin(a) * r) * cs,
    };
  });
  const [a, b] = ends as [(typeof ends)[number], (typeof ends)[number]];
  return buildTunnel(
    wobblyPath(rng, a, b, { segments: 10, sideways: 1.6, vertical: 0.5 }),
    TUNNEL_RADIUS,
  );
}

/** Rock on steep or high ground; default strata (sand, soil, clay) on gentle shelves. */
function makeMaterial(c: StyleConfig, H: Float32Array): StyleField['material'] {
  const rocky = new Uint8Array(c.nx * c.nz);
  const at = (x: number, z: number): number =>
    H[Math.min(c.nz - 1, Math.max(0, z)) * c.nx + Math.min(c.nx - 1, Math.max(0, x))] as number;
  for (let z = 0; z < c.nz; z++) {
    for (let x = 0; x < c.nx; x++) {
      const gx = (at(x + 1, z) - at(x - 1, z)) / (2 * c.cellSize);
      const gz = (at(x, z + 1) - at(x, z - 1)) / (2 * c.cellSize);
      const steep = smooth(0.55, 1.1, Math.hypot(gx, gz));
      const high = smooth(c.waterLevel + 9.5, c.waterLevel + 12, at(x, z));
      rocky[z * c.nx + x] = Math.max(steep, high) > 0.5 ? 1 : 0;
    }
  }
  return (x, _y, z, h) => {
    if (h < c.waterLevel + 1.2) return undefined;
    return rocky[z * c.nx + x] ? MATERIAL_ROCK : undefined;
  };
}

/**
 * A big terraced island: two tall hills with a low pass between them. Each rises in broad shelves
 * joined by climbable banks, with gentle ramps winding up, so every level can be reached and seen.
 * One tunnel runs through the tallest hill.
 */
export const highlandsStyle: TerrainStyleImpl = {
  prepare(c, noise, rng): StyleField {
    const peaks = makePeaks(c, rng);
    const H = heightCache(c, noise, peaks);
    const tunnel = boreTunnel(c, H, peaks[0] as Peak, rng.range(0, Math.PI * 2), rng);
    const cs = c.cellSize;
    return {
      surface: (x, z) => H[z * c.nx + x] as number,
      carve: (x, y, z) => tunnelCarve(tunnel, x * cs, y * cs, z * cs),
      material: makeMaterial(c, H),
      openAbove: () => -Infinity,
    };
  },
};
