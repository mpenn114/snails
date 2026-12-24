import {
  MATERIAL_CLAY as MATERIAL_CLAYImport,
  MATERIAL_ROCK as MATERIAL_ROCKImport,
  MATERIAL_SAND as MATERIAL_SANDImport,
  MATERIAL_SOIL as MATERIAL_SOILImport,
} from '../materials.js';
import type { Rng } from '../../rng.js';
import type { ValueNoise } from '../noise.js';
import { segmentDistance as segmentDistanceImport, wobblyPath, type Pt } from './features.js';
import { extraFeatures, smoothstep as smoothImport } from './shared.js';
import type { StyleConfig, StyleField, TerrainStyleImpl } from './types.js';

// Bound locally: test transforms turn every use of an import into a getter call, and these are
// used once or more per cell.
const MATERIAL_CLAY = MATERIAL_CLAYImport;
const MATERIAL_ROCK = MATERIAL_ROCKImport;
const MATERIAL_SAND = MATERIAL_SANDImport;
const MATERIAL_SOIL = MATERIAL_SOILImport;
const segmentDistance = segmentDistanceImport;
const smooth = smoothImport;

/** Metres the sea floor lies below the water surface. */
const SEA_DEPTH = 2.5;
/** Vertical period (m) of the sediment bands and the thickness (m) of the rock band. */
const BAND_PERIOD = 2.4;
const BAND_ROCK = 1.3;

/** A natural rock bridge across a gorge (metres): axis point, unit direction across, half width. */
interface Bridge {
  x: number;
  z: number;
  /** Unit direction across the gorge. */
  ux: number;
  uz: number;
  /** Half width of the span along the gorge (m). */
  half: number;
  /** Height (m) of the underside at the centre. */
  under: number;
}

/** Per-column data, row-major (z * nx + x). */
interface Columns {
  /** Tableland top (m). */
  top: Float32Array;
  /** Signed horizontal distance (m) to the coast; negative inland. */
  edge: Float32Array;
  /** Horizontal distance (m) to the nearest gorge centre line. */
  gorge: Float32Array;
  /** Gorge floor height (m). */
  floor: Float32Array;
  /** Base half width (m) of the gorge here. */
  half: Float32Array;
  /** Height offsets (m) above the floor of the three ledges. */
  ledge: Float32Array;
  /** Strength (0..1) of the undercut at the foot of the wall. */
  under: Float32Array;
  /** Bit i set where bridge i can matter (it is out of range elsewhere, at every height). */
  bridges: Int32Array;
}

/** Shore radius (cells) of the island at angle `a`. */
function shoreRadius(c: StyleConfig, noise: ValueNoise, a: number): number {
  const half = Math.min(c.nx, c.nz) / 2;
  return half * 0.74 * (1 + 0.14 * noise.fbm2(Math.cos(a) * 1.3 + 9, Math.sin(a) * 1.3 + 4, 2));
}

/** Gorge centre lines (metres, y = 0): one across the island and a tributary joining it. */
function makeGorges(c: StyleConfig, noise: ValueNoise, rng: Rng): Pt[][] {
  const cs = c.cellSize;
  const cx = ((c.nx - 1) / 2) * cs;
  const cz = ((c.nz - 1) / 2) * cs;
  const end = (a: number): Pt => {
    const r = (shoreRadius(c, noise, a) + 3.5) * cs;
    return { x: cx + Math.cos(a) * r, y: 0, z: cz + Math.sin(a) * r };
  };
  const a0 = rng.range(0, Math.PI * 2);
  const main = wobblyPath(rng, end(a0), end(a0 + Math.PI + rng.range(-0.3, 0.3)), {
    segments: 10,
    sideways: 4,
    vertical: 0,
  });
  const join = main[rng.int(4, 6)] as Pt;
  const side = rng.range(0, 1) < 0.5 ? 1 : -1;
  const trib = wobblyPath(rng, end(a0 + side * rng.range(1.2, 1.9)), join, {
    segments: 8,
    sideways: 3,
    vertical: 0,
  });
  const out = [main, trib];
  // Bigger maps get more tributaries, each joining the main gorge.
  for (let i = 0, n = extraFeatures(c.nx, c.nz, 3); i < n; i++) {
    const s = rng.range(0, 1) < 0.5 ? 1 : -1;
    const jn = main[rng.int(2, 8)] as Pt;
    out.push(
      wobblyPath(rng, end(a0 + s * rng.range(0.8, 2.4)), jn, {
        segments: 8,
        sideways: 3,
        vertical: 0,
      }),
    );
  }
  return out;
}

/** Bridges: one over each gorge, on a stretch away from the junction. */
function makeBridges(gorges: Pt[][], rng: Rng): Bridge[] {
  return gorges.map((g, i) => {
    const k = i === 0 ? rng.int(2, 3) : rng.int(1, 3);
    const a = g[k] as Pt;
    const b = g[k + 1] as Pt;
    const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    return {
      x: (a.x + b.x) / 2,
      z: (a.z + b.z) / 2,
      ux: -(b.z - a.z) / len,
      uz: (b.x - a.x) / len,
      half: rng.range(1.0, 1.4),
      under: rng.range(9.2, 10.2),
    };
  });
}

/** Columns further than this (m) from a gorge are not carved. */
const CARVE_REACH = 12;
/** Upper bound (m) of what {@link wallHalf} adds to the half width: undercut, ledges, wobble, rim. */
const WALL_EXTRA_MAX = 1.7 + 3 * 1.15 + 0.2 + 0.9;

/**
 * Distance (m, xz plane) from every column to the nearest gorge centre line, capped just beyond
 * {@link CARVE_REACH}. Segment by segment, visiting only the columns each one can reach.
 */
function gorgeDistances(c: StyleConfig, gorges: Pt[][], out: Float32Array): void {
  const cs = c.cellSize;
  const cap = CARVE_REACH + 1;
  const best = new Float64Array(out.length).fill(cap);
  for (const g of gorges) {
    for (let s = 0; s + 1 < g.length; s++) {
      const a = g[s] as Pt;
      const b = g[s + 1] as Pt;
      const x0 = Math.min(a.x, b.x);
      const x1 = Math.max(a.x, b.x);
      const z0 = Math.min(a.z, b.z);
      const z1 = Math.max(a.z, b.z);
      const toX = Math.min(c.nx - 1, Math.ceil((x1 + cap) / cs));
      const toZ = Math.min(c.nz - 1, Math.ceil((z1 + cap) / cs));
      for (let z = Math.max(0, Math.floor((z0 - cap) / cs)); z <= toZ; z++) {
        const pz = z * cs;
        for (let x = Math.max(0, Math.floor((x0 - cap) / cs)); x <= toX; x++) {
          const px = x * cs;
          const i = z * c.nx + x;
          const near = best[i] as number;
          // A segment whose bounding box is further off than the best so far cannot improve it.
          if (x0 - px > near || px - x1 > near || z0 - pz > near || pz - z1 > near) continue;
          const d = segmentDistance(a, b, px, 0, pz);
          if (d < near) best[i] = d;
        }
      }
    }
  }
  out.set(best);
}

/** Fills the per-column caches of column (x, z). */
function fillColumn(c: StyleConfig, noise: ValueNoise, col: Columns, x: number, z: number): void {
  const cs = c.cellSize;
  const hf = cs * c.hillFrequency;
  const i = z * c.nx + x;
  const a = Math.atan2(z - (c.nz - 1) / 2, x - (c.nx - 1) / 2);
  const r = Math.hypot(x - (c.nx - 1) / 2, z - (c.nz - 1) / 2);
  col.edge[i] = (r - shoreRadius(c, noise, a)) * cs;
  col.top[i] = 14.3 + 1.1 * noise.fbm2(x * hf * 1.2 + 3, z * hf * 1.2 - 8, 3);
  const inland = smooth(0, 7, -(col.edge[i] as number));
  col.floor[i] =
    c.waterLevel - 0.7 + 1.5 * inland + 0.35 * noise.fbm2(x * hf * 3, z * hf * 3 + 5, 2);
  col.half[i] = 2.8 + 0.9 * noise.fbm2(x * hf * 1.6 + 21, z * hf * 1.6 + 2, 2);
  for (let k = 0; k < 3; k++) {
    const w = noise.fbm2(x * hf * 1.1 + 50 * k, z * hf * 1.1 - 13 * k, 2);
    col.ledge[i * 3 + k] = 2.3 + k * 2.6 + 0.7 * w;
  }
  col.under[i] = smooth(0.0, 0.3, noise.fbm2(x * hf * 1.4 - 30, z * hf * 1.4 + 17, 2));
}

/** Builds every per-column cache. */
function buildColumns(c: StyleConfig, noise: ValueNoise, gorges: Pt[][]): Columns {
  const n = c.nx * c.nz;
  const col: Columns = {
    top: new Float32Array(n),
    edge: new Float32Array(n),
    gorge: new Float32Array(n),
    floor: new Float32Array(n),
    half: new Float32Array(n),
    ledge: new Float32Array(n * 3),
    under: new Float32Array(n),
    bridges: new Int32Array(n),
  };
  gorgeDistances(c, gorges, col.gorge);
  for (let z = 0; z < c.nz; z++) {
    for (let x = 0; x < c.nx; x++) fillColumn(c, noise, col, x, z);
  }
  return col;
}

/** Half width (m) of the gorge in column `i` at height `yy` (m): terraces, undercut, flared rim. */
function wallHalf(col: Columns, i: number, yy: number): number {
  const e = yy - (col.floor[i] as number);
  const u = col.under[i] as number;
  let hw = col.half[i] as number;
  // Undercut at the foot, so the wall above overhangs it. Terms that are zero are skipped.
  if (e > 0 && e < 2.4) hw += 1.7 * u * smooth(0, 0.5, e) * (1 - smooth(1.8, 2.4, e));
  for (let k = 0; k < 3; k++) {
    const L = col.ledge[i * 3 + k] as number;
    if (e <= L) continue;
    hw += 1.15 * (k === 0 ? 1 - u : 1) * (e >= L + 0.5 ? 1 : smooth(L, L + 0.5, e));
  }
  hw += 0.2 * Math.sin(yy * 1.9 + (col.half[i] as number) * 7);
  const top = col.top[i] as number;
  return yy > top - 1.8 ? hw + 0.9 * smooth(top - 1.8, top, yy) : hw;
}

/**
 * `wallHalf` of one column, remembered by quarter-metre step (`stamp` marks which entries are for
 * this column): neighbouring cells ask for the same heights.
 */
const wall = {
  col: null as Columns | null,
  i: -1,
  id: 0,
  stamp: new Int32Array(256),
  value: new Float64Array(256),
};

function wallHalfAt(col: Columns, i: number, yy: number): number {
  const q = yy * 4 + 1;
  if (!Number.isInteger(q) || q < 0 || q >= 256) return wallHalf(col, i, yy);
  if (wall.col !== col || wall.i !== i) {
    wall.col = col;
    wall.i = i;
    wall.id += 1;
  }
  if (wall.stamp[q] !== wall.id) {
    wall.stamp[q] = wall.id;
    wall.value[q] = wallHalf(col, i, yy);
  }
  return wall.value[q] as number;
}

/** Fills the per-column bridge masks. */
function markBridges(c: StyleConfig, bridges: Bridge[], out: Int32Array): void {
  for (let i = 0; i < out.length; i++) {
    const x = i % c.nx;
    const z = Math.floor(i / c.nx);
    bridges.forEach((b, k) => {
      if (bridgeSolid(b, c.cellSize, x, 0, z) < 1e3) out[i] = (out[i] as number) | (1 << k);
    });
  }
}

/** Signed distance of the solid kept by a bridge (negative inside), along `b`. */
function bridgeSolid(b: Bridge, cs: number, x: number, y: number, z: number): number {
  const dx = x * cs - b.x;
  const dz = z * cs - b.z;
  const across = dx * b.ux + dz * b.uz;
  const along = -dx * b.uz + dz * b.ux;
  if (Math.abs(across) > 9 || Math.abs(along) > b.half + 3) return 1e3;
  // Arched underside: high in the middle, curving down to the walls.
  const under = b.under - 0.04 * across * across;
  return Math.max(Math.abs(along) - b.half, under - y * cs);
}

/** Last column's sediment wobble: cells of a column are asked for one after another. */
const sediment = { noise: null as ValueNoise | null, key: NaN, wob: 0 };

/** Layered sediment: alternating rock and clay bands that wobble gently with position. */
function strata(noise: ValueNoise, cs: number, x: number, yy: number, z: number): number {
  const key = z * 65536 + x;
  if (sediment.noise !== noise || sediment.key !== key) {
    sediment.noise = noise;
    sediment.key = key;
    sediment.wob = noise.fbm2(x * cs * 0.07 + 31, z * cs * 0.07 - 17, 2) * 1.6;
  }
  const wob = sediment.wob;
  const band = (((yy + wob) % BAND_PERIOD) + BAND_PERIOD) % BAND_PERIOD;
  return band < BAND_ROCK ? MATERIAL_ROCK : MATERIAL_CLAY;
}

/** Carve value (m, positive = void) of column `i` at height `yy`: gorge and stream, minus bridges. */
function gorgeCarve(
  col: Columns,
  bridges: Bridge[],
  cs: number,
  i: number,
  x: number,
  y: number,
  z: number,
  current: number,
): number {
  const d = col.gorge[i] as number;
  if (d > CARVE_REACH) return -1e3;
  const yy = y * cs;
  const channel = 0.9 * (1 - smooth(0, 2.4, d));
  const floor = yy - ((col.floor[i] as number) - channel);
  // The result never exceeds the floor term, nor zero outside the wall: skip the profile then.
  if (floor <= current) return floor;
  // Open air beyond the widest the profile can ever get stays as it is.
  if (current >= 0 && d >= (col.half[i] as number) + WALL_EXTRA_MAX) return current;
  const hw = wallHalfAt(col, i, yy);
  if (hw <= d && current >= 0) return current;
  // The wall term is at most `hw - d` when positive, so it cannot raise a value already there.
  if (hw > d && current >= hw - d) return current;
  const slope = (wallHalfAt(col, i, yy + 0.25) - wallHalfAt(col, i, yy - 0.25)) / 0.5;
  const wall = (hw - d) / Math.sqrt(1 + slope * slope);
  let v = Math.min(wall, floor);
  const near = col.bridges[i] as number;
  for (let k = 0; near >> k !== 0; k++) {
    if ((near >> k) & 1) v = Math.min(v, bridgeSolid(bridges[k] as Bridge, cs, x, y, z));
  }
  return v;
}

/**
 * A high tableland island cut by a winding gorge and a tributary: steep layered-rock walls with
 * terraces and overhangs, a sandy floor with a shallow stream and rock bridges across the gorges.
 */
export const canyonStyle: TerrainStyleImpl = {
  prepare(c, noise, rng): StyleField {
    const gorges = makeGorges(c, noise, rng);
    const bridges = makeBridges(gorges, rng);
    const col = buildColumns(c, noise, gorges);
    markBridges(c, bridges, col.bridges);
    const cs = c.cellSize;
    const sea = c.waterLevel - SEA_DEPTH;
    return {
      surface: (x, z) => {
        const i = z * c.nx + x;
        const beach = 1 - smooth(0, 8, col.edge[i] as number);
        return sea + (c.waterLevel + 0.6 - sea) * beach;
      },
      add: (x, y, z) => {
        const i = z * c.nx + x;
        const yy = y * cs;
        const e = (col.edge[i] as number) - 1.4 * (1 - smooth(6, 8, yy));
        if (e > 3) return 1e3;
        return Math.max(e, yy - (col.top[i] as number));
      },
      carves: (x, z) => (col.gorge[z * c.nx + x] as number) <= CARVE_REACH,
      carve: (x, y, z, _h, v) => gorgeCarve(col, bridges, cs, z * c.nx + x, x, y, z, v),
      openAbove: (x, z) => {
        const i = z * c.nx + x;
        // Far enough offshore there is no plateau at all, at any height.
        return (col.edge[i] as number) > 3 + 1.4 ? -Infinity : (col.top[i] as number);
      },
      material: (x, y, z) => {
        const i = z * c.nx + x;
        const yy = y * cs;
        if ((col.edge[i] as number) > 1.5) return undefined;
        const depth = (col.top[i] as number) - yy;
        if (depth < 0.8) return MATERIAL_SOIL;
        const e = yy - (col.floor[i] as number);
        if (e < 1 && (col.gorge[i] as number) < (col.half[i] as number) + 1.5) return MATERIAL_SAND;
        if (yy < c.waterLevel + 1 && (col.edge[i] as number) > -3) return MATERIAL_SAND;
        return strata(noise, cs, x, yy, z);
      },
    };
  },
};
