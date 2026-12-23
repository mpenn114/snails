import { rampBox, type RampSpec } from './ramp.js';
import type { KnownFloors, ReachabilityMap } from './reachability.js';
import type { SdfGrid } from './sdf-grid.js';

/** The grid and its latest whole-map analysis. */
export interface FloorSource {
  grid: SdfGrid;
  map: ReachabilityMap;
}

/** The old floors, with the columns any of the new ramps can have changed flagged for rescan. */
export function floorsAfter(ctx: FloorSource, cut: readonly RampSpec[]): KnownFloors {
  const { map, grid } = ctx;
  const dirty = new Uint8Array(map.nx * map.nz);
  for (const ramp of cut) {
    // One column of margin: a floor's slope test reads its neighbours.
    const { x0, x1, z0, z1 } = rampBox(grid, ramp, 0, 0);
    for (let z = Math.max(0, z0 - 1); z <= Math.min(map.nz - 1, z1 + 1); z++) {
      for (let x = Math.max(0, x0 - 1); x <= Math.min(map.nx - 1, x1 + 1); x++) {
        dirty[x + map.nx * z] = 1;
      }
    }
  }
  return { colStart: map.colStart, nodeY: map.nodeY, dirty };
}

/**
 * Floors of the cell box [x0, x1] x [z0, z1] taken from the whole-map analysis, so a trial on a
 * sub-grid only rescans the columns that can differ: those any of `ramps` touched, and the box's
 * rim (whose slope test reads cells outside the box).
 */
export function boxFloors(
  ctx: FloorSource,
  [x0, x1, z0, z1]: readonly [number, number, number, number],
  ramps: readonly RampSpec[],
): KnownFloors {
  const { map } = ctx;
  const all = floorsAfter(ctx, ramps).dirty;
  const nx = x1 - x0 + 1;
  const nz = z1 - z0 + 1;
  const colStart = new Int32Array(nx * nz + 1);
  const dirty = new Uint8Array(nx * nz);
  const ys: number[] = [];
  for (let z = 0; z < nz; z++) {
    for (let x = 0; x < nx; x++) {
      const c = x + nx * z;
      const from = x + x0 + map.nx * (z + z0);
      const rim = x === 0 || z === 0 || x === nx - 1 || z === nz - 1;
      dirty[c] = rim || all[from] === 1 ? 1 : 0;
      const end = map.colStart[from + 1] as number;
      for (let i = map.colStart[from] as number; i < end; i++) ys.push(map.nodeY[i] as number);
      colStart[c + 1] = ys.length;
    }
  }
  return { colStart, nodeY: new Float32Array(ys), dirty };
}
