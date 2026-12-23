import type { SnailView } from './snail-view.js';

/** Turns chosen snails locally, ahead of what the server has echoed back. */
export class FacingOverride {
  private current: { snailId: string; facing: number } | null = null;

  /** Faces `snailId` along `facing` (radians) until set again; null removes the override. */
  set(override: { snailId: string; facing: number } | null): void {
    this.current = override;
  }

  /** The views with the override applied. */
  apply(views: SnailView[]): SnailView[] {
    const o = this.current;
    if (o) for (const v of views) if (v.id === o.snailId) v.facing = o.facing;
    return views;
  }
}
