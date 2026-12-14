import type { SdfGrid } from '@snails/core';

/** Probe distances (m) along the normal: the full set and the cheap pair. */
export const AO_PROBES_FULL = [0.8, 1.9, 3.6] as const;
/** Probe distances for cheap tiers and coarse LOD chunks (two samples per vertex). */
export const AO_PROBES_CHEAP = [1.2, 3.0] as const;
/** Weights of the full probes (near probes matter most). */
const FULL_WEIGHTS = [0.45, 0.35, 0.2] as const;
const CHEAP_WEIGHTS = [0.55, 0.45] as const;

/**
 * Bakes crevice ambient occlusion into the 4th component of the `aMatW` array: 0 in the open,
 * towards 1 deep in a crevice, crater, tunnel or under an overhang. A probe `d` metres out along
 * the vertex normal sits in free space when the SDF there is about `d`; the shortfall
 * `(d - sdf) / d` is how much solid crowds the point. It runs on the main thread beside
 * `materialWeights` (a few trilinear samples per vertex), so the worker and its transport are
 * untouched and dirty chunks re-mesh as before. Purely cosmetic: it only reads the grid.
 */
export function bakeAmbientOcclusion(
  grid: SdfGrid,
  positions: Float32Array,
  normals: Float32Array,
  matW: Float32Array,
  cheap = false,
): void {
  const probes: readonly number[] = cheap ? AO_PROBES_CHEAP : AO_PROBES_FULL;
  const weights: readonly number[] = cheap ? CHEAP_WEIGHTS : FULL_WEIGHTS;
  const ws = grid.worldSize();
  const p = { x: 0, y: 0, z: 0 };
  for (let v = 0, o = 3; v < positions.length; v += 3, o += 4) {
    const nx = normals[v] ?? 0;
    const ny = normals[v + 1] ?? 0;
    const nz = normals[v + 2] ?? 0;
    let occ = 0;
    for (let i = 0; i < probes.length; i++) {
      const d = probes[i] as number;
      p.x = (positions[v] ?? 0) + nx * d;
      p.y = (positions[v + 1] ?? 0) + ny * d;
      p.z = (positions[v + 2] ?? 0) + nz * d;
      // Outside the grid is open sky or the map edge: no occlusion.
      if (p.x < 0 || p.z < 0 || p.y < 0 || p.x > ws.x || p.y > ws.y || p.z > ws.z) continue;
      const short = (d - grid.sampleLinear(p)) / d;
      if (short > 0) occ += (short > 1 ? 1 : short) * (weights[i] as number);
    }
    matW[o] = occ > 1 ? 1 : occ;
  }
}
