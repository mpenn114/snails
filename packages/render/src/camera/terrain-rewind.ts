import type { SdfGrid } from '@snails/core';

interface Change {
  index: number;
  before: number;
  after: number;
}

/**
 * Lets a replay show the ground as it was before a shot: keeps a copy of the render grid taken at
 * the shot, swaps the changed samples back, and restores them afterwards.
 */
export class TerrainRewind {
  private saved: Float32Array | null = null;
  private changes: Change[] | null = null;

  constructor(private readonly grid: SdfGrid) {}

  /** Remembers the current ground (call before the shot's carve is applied). */
  capture(): void {
    if (this.changes) return;
    if (!this.saved || this.saved.length !== this.grid.data.length)
      this.saved = Float32Array.from(this.grid.data);
    else this.saved.set(this.grid.data);
  }

  /** Whether the ground is currently rewound. */
  get rewound(): boolean {
    return this.changes !== null;
  }

  /** Shows the captured ground; false when nothing was captured. */
  rewind(): boolean {
    const saved = this.saved;
    if (!saved || this.changes) return false;
    const now = this.grid.data;
    this.changes = [];
    for (let i = 0; i < saved.length; i++)
      if (saved[i] !== now[i])
        this.changes.push({ index: i, before: saved[i] as number, after: now[i] as number });
    this.write('before');
    return true;
  }

  /** Puts the present ground back. */
  restore(): void {
    if (!this.changes) return;
    this.write('after');
    this.changes = null;
  }

  private write(which: 'before' | 'after'): void {
    const g = this.grid;
    const plane = g.nx * g.ny;
    for (const c of this.changes ?? []) {
      const i = c.index;
      g.set(i % g.nx, Math.floor(i / g.nx) % g.ny, Math.floor(i / plane), c[which]);
    }
  }
}
