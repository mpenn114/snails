import type { Vec3 } from '../state/types.js';
import { MATERIAL_SOIL } from './materials.js';
import type { ChunkId, SdfGrid } from './sdf-grid.js';

/** A wall of new terrain: an upright box whose long side runs along `axis`. Plain data. */
export interface FillShape {
  /** Ground point the wall grows from. */
  centre: Vec3;
  /** Horizontal unit vector along the wall. */
  axis: { x: number; z: number };
  width: number;
  height: number;
  thickness: number;
  /** Points kept clear (snails, crates) and the clearance radius around them. */
  keepOut: Vec3[];
  keepOutRadius: number;
}

/** How far below the impact point the wall is rooted, so it never floats. */
const ROOT = 0.6;
/** Rounding radius of the wall's edges. */
const ROUND = 0.3;

/** Signed distance from a world point to the rounded wall box (negative inside). */
function boxDistance(s: FillShape, px: number, py: number, pz: number): number {
  const dx = px - s.centre.x;
  const dz = pz - s.centre.z;
  const u = dx * s.axis.x + dz * s.axis.z;
  const w = dz * s.axis.x - dx * s.axis.z;
  const half = (s.height + ROOT) / 2;
  const v = py - (s.centre.y - ROOT + half);
  const qu = Math.abs(u) - s.width / 2 + ROUND;
  const qv = Math.abs(v) - half + ROUND;
  const qw = Math.abs(w) - s.thickness / 2 + ROUND;
  const outside = Math.hypot(Math.max(qu, 0), Math.max(qv, 0), Math.max(qw, 0));
  return outside + Math.min(Math.max(qu, qv, qw), 0) - ROUND;
}

/**
 * New SDF value of one cell after filling (pure; the renderer's replica uses it too): the union
 * of the existing terrain and the wall, except inside the keep-out spheres.
 */
export function filledCellValue(
  grid: SdfGrid,
  x: number,
  y: number,
  z: number,
  shape: FillShape,
): number {
  const old = grid.get(x, y, z);
  const cs = grid.cellSize;
  const px = x * cs;
  const py = y * cs;
  const pz = z * cs;
  const next = Math.fround(Math.min(old, boxDistance(shape, px, py, pz)));
  if (next === old) return old;
  const blocked = shape.keepOut.some(
    (k) => Math.hypot(px - k.x, py - k.y, pz - k.z) < shape.keepOutRadius,
  );
  return blocked ? old : next;
}

/**
 * Adds a wall to the grid, marking changed cells dirty. Cells that become solid take the soil
 * material. Returns the changed chunk ids (sorted, with border neighbours marked dirty).
 */
export function fillSolid(grid: SdfGrid, shape: FillShape): ChunkId[] {
  const cs = grid.cellSize;
  const reach = Math.max(shape.width, shape.thickness) / 2 + 1;
  const lo = (v: number): number => Math.max(0, Math.floor(v / cs));
  const hi = (v: number, n: number): number => Math.min(n - 1, Math.ceil(v / cs));
  const { x: cx, y: cy, z: cz } = shape.centre;
  const touched = new Set<ChunkId>();
  for (let z = lo(cz - reach); z <= hi(cz + reach, grid.nz); z++) {
    for (let y = lo(cy - ROOT - 1); y <= hi(cy + shape.height + 1, grid.ny); y++) {
      for (let x = lo(cx - reach); x <= hi(cx + reach, grid.nx); x++) {
        const old = grid.get(x, y, z);
        const next = filledCellValue(grid, x, y, z, shape);
        if (next === old) continue;
        if (old >= 0 && next < 0) grid.materials[grid.index(x, y, z)] = MATERIAL_SOIL;
        grid.set(x, y, z, next);
        touched.add(grid.chunkOf(x, y, z));
      }
    }
  }
  return [...touched].sort((a, b) => a - b);
}
