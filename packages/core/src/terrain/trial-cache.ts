import type { ReachabilityMap } from './reachability.js';

/** A cell box [x0, x1] x [z0, z1] of the grid. */
export type CellBox = readonly [number, number, number, number];

/**
 * Remembers the analyses of trial boxes. Later rounds try the same ramps again, and an analysis
 * depends only on the cells of its box, so it stays valid until a cut ramp changes one of them.
 */
export class TrialCache {
  private readonly entries = new Map<string, { box: CellBox; map: ReachabilityMap }>();

  /** The analysis stored under `box` and `shape` (the ramp applied, if any), built on a miss. */
  get(box: CellBox, shape: string, build: () => ReachabilityMap): ReachabilityMap {
    const key = `${box.join()};${shape}`;
    let hit = this.entries.get(key);
    if (!hit) {
      hit = { box, map: build() };
      this.entries.set(key, hit);
    }
    return hit.map;
  }

  /** Forgets every box overlapping the cells `changed`. */
  forget(changed: { x0: number; x1: number; z0: number; z1: number }): void {
    for (const [key, { box }] of this.entries) {
      const [x0, x1, z0, z1] = box;
      if (x0 <= changed.x1 && x1 >= changed.x0 && z0 <= changed.z1 && z1 >= changed.z0) {
        this.entries.delete(key);
      }
    }
  }
}
