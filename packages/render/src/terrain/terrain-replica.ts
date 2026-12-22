import { carvedCellValue, fillSolid, maxCarveScale } from '@snails/core';
import type { FallenCluster, SdfGrid, SimEvent } from '@snails/core';

/** Minimal dirty-marking surface of a mesh manager (or anything remeshing chunks). */
export interface ChunkDirtyTarget {
  /** Marks one chunk as needing a remesh. */
  markDirty(id: number): void;
}

/** Options for {@link TerrainReplica}. */
export interface TerrainReplicaOptions {
  /** Render-owned grid copy (the one the mesh manager meshes). */
  grid: SdfGrid;
  /** Receives dirty chunks directly; optional because the grid's own dirty flags also work. */
  target?: ChunkDirtyTarget;
  /** Called once per applied collapse, e.g. to animate falling debris. */
  onFallen?: (clusters: readonly FallenCluster[]) => void;
}

/**
 * Render-local copy of the terrain that applies server events (collapse writes the exact samples the event carries). It never calls core's mutating
 * terrain functions; the sphere subtraction is re-implemented to be bit-identical to core's.
 */
export class TerrainReplica {
  readonly grid: SdfGrid;
  private readonly seen = new WeakSet<object>();

  /** Wraps the grid copy. */
  constructor(private readonly opts: TerrainReplicaOptions) {
    this.grid = opts.grid;
  }

  /** Number of carve and collapse events applied so far (live and history). */
  applied = 0;

  /** Applies relevant events (carve, fill, collapse); everything else and repeats are ignored. */
  applyEvents(events: readonly SimEvent[]): void {
    this.apply(events, true);
  }

  /**
   * Applies a catch-up history silently: same grid writes and dirty marking as live events but no
   * `onFallen` debris callback. Chunks are only flagged dirty, so the mesh manager rebuilds them
   * in its normal budgeted pass instead of once per event.
   */
  applyHistory(events: readonly SimEvent[]): void {
    this.apply(events, false);
  }

  private apply(events: readonly SimEvent[], notify: boolean): void {
    for (const e of events) {
      if (this.seen.has(e)) continue;
      if (e.type === 'terrainCarved') {
        this.seen.add(e);
        this.applied++;
        this.carve(e.centre, e.radius, e.power);
        this.markChunks(e.chunks);
      } else if (e.type === 'terrainFilled') {
        this.seen.add(e);
        this.applied++;
        // Core's fill is the only writer, so the replica runs the very same function.
        fillSolid(this.grid, e);
        this.markChunks(e.chunks);
      } else if (e.type === 'terrainCollapsed') {
        this.seen.add(e);
        this.applied++;
        const g = this.grid;
        const plane = g.nx * g.ny;
        e.cellIndices.forEach((i, k) => {
          g.set(
            i % g.nx,
            Math.floor(i / g.nx) % g.ny,
            Math.floor(i / plane),
            e.cellValues[k] as number,
          );
        });
        this.markChunks(e.chunks);
        if (notify) this.opts.onFallen?.(e.fallen);
      }
    }
  }

  /** CSG difference of a sphere with per-material resistance (core's pure per-cell rule). */
  private carve(c: { x: number; y: number; z: number }, radius: number, power?: number): void {
    if (!(radius > 0)) return;
    const g = this.grid;
    const cs = g.cellSize;
    const reach = radius * maxCarveScale(g.materialTable);
    const lo = (v: number): number => Math.max(0, Math.floor((v - reach) / cs));
    const hi = (v: number, n: number): number => Math.min(n - 1, Math.ceil((v + reach) / cs));
    for (let z = lo(c.z); z <= hi(c.z, g.nz); z++) {
      for (let y = lo(c.y); y <= hi(c.y, g.ny); y++) {
        for (let x = lo(c.x); x <= hi(c.x, g.nx); x++) {
          const next = carvedCellValue(g, x, y, z, c, radius, power);
          if (next !== g.get(x, y, z)) g.set(x, y, z, next);
        }
      }
    }
  }

  /** Marks event chunks plus their border neighbours (halo) dirty. */
  private markChunks(ids: readonly number[]): void {
    const t = this.opts.target;
    if (!t) return;
    const g = this.grid;
    for (const id of ids) {
      const cx = id % g.chunksX;
      const cy = Math.floor(id / g.chunksX) % g.chunksY;
      const cz = Math.floor(id / (g.chunksX * g.chunksY));
      for (let dz = -1; dz <= 1; dz++)
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const n = g.chunkIdAt(cx + dx, cy + dy, cz + dz);
            if (n >= 0) t.markDirty(n);
          }
    }
  }
}
