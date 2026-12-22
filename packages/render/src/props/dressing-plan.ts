/** Deterministic placement of grass tufts and dressing vignettes over a heightfield. */
import type { SdfGrid, TerrainStyle } from '@snails/core';
import { seededRandom } from '../snail/shell-geometry.js';
import type { OriginalHeightMap } from '../terrain/original-height.js';
import { DRESS_KINDS, DRESSING, type DressKind, type DressName } from './dressing-catalog.js';
import { clusterNoise, surfaceHeight } from './prop-plan.js';

/** One placed plant or prop. */
export interface Spot {
  x: number;
  y: number;
  z: number;
  yaw: number;
  scale: number;
  normal: { x: number; y: number; z: number };
}

/** A placed dressing piece. */
export interface DressSpot extends Spot {
  name: DressName;
}

/** A grass tuft or clover patch. */
export interface TuftSpot extends Spot {
  clover: boolean;
  /** 0..1 position between the lush and dry grass colours. */
  dry: number;
}

/** Inputs shared by both planners. */
export interface DressPlanOptions {
  grid: SdfGrid;
  heights: OriginalHeightMap;
  style: TerrainStyle;
  seed: number;
  waterLevel: number;
  /** Points (snail spawns) that keep clear of tall pieces. */
  avoid: readonly { x: number; y: number; z: number }[];
}

/** Bilinear height of the map at world (x, z), in metres. */
export function heightAt(map: OriginalHeightMap, cell: number, x: number, z: number): number {
  const fx = Math.min(map.width - 1.001, Math.max(0, x / cell));
  const fz = Math.min(map.depth - 1.001, Math.max(0, z / cell));
  const i = Math.floor(fx);
  const k = Math.floor(fz);
  const tx = fx - i;
  const tz = fz - k;
  const h = (a: number, b: number): number => map.heights[b * map.width + a] as number;
  const top = h(i, k) * (1 - tx) + h(i + 1, k) * tx;
  const bottom = h(i, k + 1) * (1 - tx) + h(i + 1, k + 1) * tx;
  return top * (1 - tz) + bottom * tz;
}

/** Ground under (x, z) when it is dry, gentle enough and inside the map; else null. */
export function groundAt(o: DressPlanOptions, x: number, z: number, minUp: number): Spot | null {
  const ws = o.grid.worldSize();
  if (x < 0.6 || z < 0.6 || x > ws.x - 0.6 || z > ws.z - 0.6) return null;
  const cs = o.grid.cellSize;
  if (heightAt(o.heights, cs, x, z) < o.waterLevel + 0.3) return null;
  const y = surfaceHeight(o.grid, x, z);
  if (y === null || y < o.waterLevel + 0.35) return null;
  const normal = o.grid.normal({ x, y, z });
  if (normal.y < minUp) return null;
  return { x, y, z, yaw: 0, scale: 1, normal };
}

/** True where the surface is soil (turf grows there), not sand, clay or bare rock. */
export function isTurf(grid: SdfGrid, s: Spot): boolean {
  const cs = grid.cellSize;
  const id = grid.materialTable.indexOf(
    grid.materialAt(Math.round(s.x / cs), Math.round((s.y - cs * 0.6) / cs), Math.round(s.z / cs)),
  );
  return id < 1 || id > 3;
}

/**
 * Grass tufts in drifts over turf, with a denser fringe along cliff tops so blades hang into the
 * silhouette, and clover in its own patches.
 */
export function planTufts(o: DressPlanOptions, count: number): TuftSpot[] {
  const rnd = seededRandom(o.seed ^ 0x51ed270b);
  const ws = o.grid.worldSize();
  const cs = o.grid.cellSize;
  const out: TuftSpot[] = [];
  const beach = o.waterLevel + 1.9;
  for (
    let tries = 0;
    out.length < count && tries < count * (o.style === 'canyon' ? 5 : 14);
    tries++
  ) {
    const x = rnd() * ws.x;
    const z = rnd() * ws.z;
    const h = heightAt(o.heights, cs, x, z);
    if (h < beach) continue;
    const edge = [
      [0.7, 0],
      [-0.7, 0],
      [0, 0.7],
      [0, -0.7],
    ].some(([dx, dz]) => heightAt(o.heights, cs, x + (dx as number), z + (dz as number)) < h - 1.2);
    const drift = clusterNoise(o.seed + 11, x, z, 3.2);
    if (!edge && rnd() > Math.max(0.06, (drift - 0.36) * 3)) continue;
    // Dry maps keep only scattered tussocks.
    if (o.style === 'canyon' && rnd() > 0.3) continue;
    const s = groundAt(o, x, z, 0.72);
    if (!s || !isTurf(o.grid, s)) continue;
    const clover = !edge && clusterNoise(o.seed + 29, x, z, 2.4) > 0.68;
    const size = (0.65 + rnd() * 0.55) * (edge ? 1.15 : 0.7 + drift * 0.6);
    const dry = Math.min(1, Math.max(0, (clusterNoise(o.seed + 5, x, z, 9) - 0.45) * 3));
    out.push({ ...s, yaw: rnd() * Math.PI * 2, scale: size, clover, dry });
  }
  return out;
}

/** Garden pieces are oversized next to a snail: that is what sells the scale. */
const HERO_SCALE = 1.3;

interface Planner {
  o: DressPlanOptions;
  rnd: () => number;
  out: DressSpot[];
}

/** Places one piece if its ground, water and snail clearances allow it. */
function place(
  p: Planner,
  name: DressName,
  x: number,
  z: number,
  size: number,
  yaw: number,
): boolean {
  const scale = size * HERO_SCALE;
  const kind: DressKind = DRESS_KINDS[name];
  const s = groundAt(p.o, x, z, kind.flat ? 0.8 : 0.84);
  if (!s) return false;
  const tall = kind.height * scale > 0.7;
  const clear = tall ? 2.2 + kind.radius * scale : 0.9;
  if (p.o.avoid.some((a) => Math.hypot(a.x - x, a.y - s.y, a.z - z) < clear)) return false;
  p.out.push({ ...s, name, yaw, scale });
  return true;
}

/** How flat and open the ground around a candidate vignette centre is (higher is better). */
function score(p: Planner, c: Spot, centres: readonly Spot[]): number {
  const cs = p.o.grid.cellSize;
  let flat = 0;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const h = heightAt(p.o.heights, cs, c.x + Math.cos(a) * 1.8, c.z + Math.sin(a) * 1.8);
    if (Math.abs(h - c.y) < 0.6) flat++;
  }
  const near = centres.reduce((m, q) => Math.min(m, Math.hypot(q.x - c.x, q.z - c.z)), 40);
  return flat * 2 + Math.min(near, 16);
}

/** Picks a well spread, flat spot for the next vignette. */
function pickCentre(p: Planner, centres: readonly Spot[]): Spot | null {
  const ws = p.o.grid.worldSize();
  let best: Spot | null = null;
  let bestScore = -Infinity;
  for (let tries = 0, found = 0; tries < 400 && found < 24; tries++) {
    const s = groundAt(p.o, p.rnd() * ws.x, p.rnd() * ws.z, 0.9);
    if (!s || p.o.avoid.some((a) => Math.hypot(a.x - s.x, a.z - s.z) < 3.5)) continue;
    found++;
    const v = score(p, s, centres);
    if (v > bestScore) [best, bestScore] = [s, v];
  }
  return best;
}

/** Composes `clusters` vignettes plus a sprinkle of litter for the map style. */
export function planDressing(o: DressPlanOptions, clusters: number): DressSpot[] {
  const p: Planner = { o, rnd: seededRandom(o.seed ^ 0x2f6e2b1), out: [] };
  const set = DRESSING[o.style];
  const centres: Spot[] = [];
  for (let i = 0; i < clusters; i++) {
    const centre = pickCentre(p, centres);
    if (!centre) break;
    centres.push(centre);
    const turn = p.rnd() * Math.PI * 2;
    const vignette = set.vignettes[i % set.vignettes.length] ?? [];
    for (const [name, dx, dz, scale] of vignette) {
      const [ox, oz] = [dx * HERO_SCALE, dz * HERO_SCALE];
      const x = centre.x + ox * Math.cos(turn) - oz * Math.sin(turn);
      const z = centre.z + ox * Math.sin(turn) + oz * Math.cos(turn);
      const yaw = name === 'fence' ? -turn : -turn + (p.rnd() - 0.5) * 1.2;
      const ok = place(p, name, x, z, scale, yaw);
      // A vignette without its focal piece is just debris: skip the rest.
      if (!ok && dx === 0 && dz === 0 && p.out.length === 0) break;
    }
  }
  const ws = o.grid.worldSize();
  for (let i = 0, placed = 0; i < clusters * 30 && placed < clusters * 3; i++) {
    const name = set.litter[placed % set.litter.length] as DressName;
    const scale = 0.45 + p.rnd() * 0.35;
    if (place(p, name, p.rnd() * ws.x, p.rnd() * ws.z, scale, p.rnd() * 6.28)) placed++;
  }
  return p.out;
}
