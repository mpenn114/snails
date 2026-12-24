import type { Rng } from '../rng.js';
import type { TerrainDescriptor, Vec3 } from '../state/types.js';
import { ensureReachable, largestRegion } from './connect.js';
import { analyzeReachability, nodeNear, type ReachabilityMap } from './reachability.js';
import { ValueNoise } from './noise.js';
import { SdfGrid } from './sdf-grid.js';
import { materialForCell as materialForCellImport } from './strata.js';
import { TERRAIN_STYLE_IMPLS, type TerrainStyle } from './styles/index.js';

// Bound locally: test transforms turn every use of an import into a getter call, and these are
// used once or more per cell.
const materialForCell = materialForCellImport;

/** Parameters for the procedural terrain generator (lengths in metres). */
export interface TerrainGenConfig {
  nx: number;
  ny: number;
  nz: number;
  cellSize: number;
  /** Mean surface height (m). */
  baseHeight: number;
  /** Hill height variation (m, +/-). */
  hillAmplitude: number;
  /** Hill noise frequency (cycles per metre). */
  hillFrequency: number;
  octaves: number;
  /** 0 = no caves; ~0.1..0.5 typical. */
  caveDensity: number;
  /** Cave noise frequency (cycles per metre). */
  caveFrequency: number;
  /** World Y of the water surface (m). */
  waterLevel: number;
  /** Push terrain below water towards the map edges. */
  islandFalloff: boolean;
  /** Map archetype; omitted means `island`. */
  style?: TerrainStyle;
  /**
   * Cut ramps, causeways and tunnels so every sizeable standable region is reachable (default
   * true). `false` keeps the raw style shape, for tests of the style fields themselves.
   */
  connect?: boolean;
}

/** Default config: a 48 m x 24 m x 48 m arena at 0.5 m cells. */
export const DEFAULT_TERRAIN_CONFIG: TerrainGenConfig = {
  nx: 96,
  ny: 48,
  nz: 96,
  cellSize: 0.5,
  baseHeight: 9,
  hillAmplitude: 5,
  hillFrequency: 0.04,
  octaves: 4,
  caveDensity: 0.18,
  caveFrequency: 0.08,
  waterLevel: 4,
  islandFalloff: true,
};

/**
 * Generates terrain. All chunks are left dirty so the renderer meshes everything initially;
 * callers should `takeDirtyChunks()` once consumed.
 */
export function generateTerrain(
  config: TerrainGenConfig,
  rng: Rng,
): { grid: SdfGrid; descriptor: TerrainDescriptor } {
  const { nx, ny, nz, cellSize: cs } = config;
  const noise = new ValueNoise(rng);
  const field = TERRAIN_STYLE_IMPLS[config.style ?? 'island'].prepare(config, noise, rng);
  const grid = new SdfGrid(nx, ny, nz, cs);
  const band = 4 * cs;
  const strata = { cellSize: cs, waterLevel: config.waterLevel };
  for (let z = 0; z < nz; z++) {
    for (let x = 0; x < nx; x++) {
      const h = field.surface(x, z);
      // From `sky` up every cell is the same open air, so the column is filled in one go.
      const top = field.openAbove ? Math.max(h, field.openAbove(x, z)) : Infinity;
      const sky = Math.min(ny, Math.max(0, Math.ceil((top + band) / cs)));
      const cut = field.carve && (field.carves?.(x, z) ?? true);
      for (let y = 0, i = grid.index(x, 0, z); y < sky; y++, i += nx) {
        let v = y * cs - h;
        // The clamp below makes these no-ops once saturated, so their cost is skipped.
        if (field.add && v > -band) v = Math.min(v, field.add(x, y, z, h));
        if (cut && v < band) v = Math.max(v, field.carve!(x, y, z, h, v));
        grid.data[i] = v > band ? band : v < -band ? -band : v;
        // Material is laid out from the pre-cave surface height so strata ignore caves.
        grid.materials[i] =
          field.material?.(x, y, z, h) ?? materialForCell(noise, strata, x, y, z, h);
      }
      if (sky < ny) {
        const air = field.material?.(x, sky, z, h) ?? materialForCell(noise, strata, x, sky, z, h);
        for (let y = sky, i = grid.index(x, sky, z); y < ny; y++, i += nx) {
          grid.data[i] = band;
          grid.materials[i] = air;
        }
      }
    }
  }
  if (config.connect !== false) ensureReachable(grid, config.waterLevel);
  for (const id of grid.chunkIds()) grid.markDirty(id);
  const descriptor: TerrainDescriptor = { nx, ny, nz, cellSize: cs, waterLevel: config.waterLevel };
  return { grid, descriptor };
}

function surfaceAt(grid: SdfGrid, x: number, z: number): number | null {
  for (let y = grid.ny - 2; y >= 0; y--) {
    const a = grid.get(x, y, z);
    if (a < 0) {
      const b = grid.get(x, y + 1, z);
      if (b <= 0) return null;
      return (y + a / (a - b)) * grid.cellSize;
    }
  }
  return null;
}

/** Smallest spacing of the fallback pass: two snails (radius 0.5) never overlap. */
const MIN_FALLBACK_SPACING = 1.1;

/** Steepest surface (normal.y) the strict pass accepts, and the fallback pass for crowded lobbies. */
const STRICT_FLATNESS = 0.85;
const FALLBACK_FLATNESS = 0.6;

/** A dry, gentle, open-sky surface point at cell column (x, z), or null. */
function spawnCandidate(
  grid: SdfGrid,
  descriptor: TerrainDescriptor,
  x: number,
  z: number,
  ok: SpawnFilter,
  flatness = STRICT_FLATNESS,
): Vec3 | null {
  const y = surfaceAt(grid, x, z);
  if (y === null || y < descriptor.waterLevel + 0.5) return null;
  const p = { x: x * grid.cellSize, y, z: z * grid.cellSize };
  return grid.normal(p).y < flatness || !ok(x, z, y) ? null : p;
}

/** Extra test of a spawn column (cell x, z; surface height y m). */
type SpawnFilter = (x: number, z: number, y: number) => boolean;

/** Accepts only ground in the biggest connected standable region (everything else is walled off). */
function mainRegionFilter(map: ReachabilityMap): SpawnFilter {
  const main = largestRegion(map);
  return (x, z, y) => {
    const n = nodeNear(map, x, z, y);
    return n >= 0 && Math.abs((map.nodeY[n] as number) - y) < 0.6 && map.comp[n] === main;
  };
}

const farEnough = (out: readonly Vec3[], p: Vec3, spacing: number): boolean =>
  !out.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < spacing);

/**
 * Fallback for crowded lobbies (up to 8 teams x 8 snails on a small map): scans every valid
 * surface cell in a seeded shuffled order and tops `out` up at shrinking spacings, so spread
 * stays as wide as the terrain allows. Only runs when the normal pass came up short.
 */
function topUpSpawnPoints(
  grid: SdfGrid,
  descriptor: TerrainDescriptor,
  count: number,
  rng: Rng,
  minSpacing: number,
  out: Vec3[],
  ok: SpawnFilter,
): void {
  const candidates: Vec3[] = [];
  const margin = 2;
  for (let z = margin; z <= grid.nz - 1 - margin; z++) {
    for (let x = margin; x <= grid.nx - 1 - margin; x++) {
      const p = spawnCandidate(grid, descriptor, x, z, ok, FALLBACK_FLATNESS);
      if (p) candidates.push(p);
    }
  }
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [candidates[i], candidates[j]] = [candidates[j] as Vec3, candidates[i] as Vec3];
  }
  for (let s = minSpacing * 0.75; out.length < count; s = Math.max(MIN_FALLBACK_SPACING, s * 0.8)) {
    for (const p of candidates) {
      if (out.length >= count) return;
      if (farEnough(out, p, s)) out.push(p);
    }
    if (s <= MIN_FALLBACK_SPACING) return;
  }
}

/** One placement attempt: the normal random pass, then the crowded-lobby fallback. */
function placeSpawns(
  grid: SdfGrid,
  descriptor: TerrainDescriptor,
  count: number,
  rng: Rng,
  minSpacing: number,
  ok: SpawnFilter,
): Vec3[] {
  const out: Vec3[] = [];
  const margin = 2;
  for (let i = 0; i < count * 300 && out.length < count; i++) {
    const x = rng.int(margin, grid.nx - 1 - margin);
    const z = rng.int(margin, grid.nz - 1 - margin);
    const p = spawnCandidate(grid, descriptor, x, z, ok);
    if (p && farEnough(out, p, minSpacing)) out.push(p);
  }
  if (out.length < count) topUpSpawnPoints(grid, descriptor, count, rng, minSpacing, out, ok);
  return out;
}

/**
 * Picks up to `count` deterministic spawn points on gentle, dry, solid surface (the topmost
 * surface of a column, so the sky above is open), at least `minSpacing` metres apart
 * (horizontally). Spawns only land in the biggest connected standable region, so no team starts
 * walled off from the rest. If the normal random pass cannot place everyone, a fallback pass
 * tightens the spacing down to {@link MIN_FALLBACK_SPACING}, and only if that still falls short
 * are other regions allowed. May still return fewer. With `prefer`, spots passing it are used
 * first (highlands: an open view), as long as they are enough for everyone.
 */
export function findSpawnPoints(
  grid: SdfGrid,
  descriptor: TerrainDescriptor,
  count: number,
  rng: Rng,
  minSpacing: number,
  prefer?: (p: Vec3) => boolean,
): Vec3[] {
  const map = analyzeReachability(grid, descriptor.waterLevel);
  const inMain = mainRegionFilter(map);
  if (prefer) {
    const cs = grid.cellSize;
    const both: SpawnFilter = (x, z, y) => inMain(x, z, y) && prefer({ x: x * cs, y, z: z * cs });
    const liked = placeSpawns(grid, descriptor, count, rng, minSpacing, both);
    if (liked.length >= count) return liked;
  }
  const main = placeSpawns(grid, descriptor, count, rng, minSpacing, inMain);
  if (main.length >= count) return main;
  return placeSpawns(grid, descriptor, count, rng, minSpacing, () => true);
}
