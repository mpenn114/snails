import type { SnailView } from './snail-view.js';

/** One snail's local view override. */
interface Override {
  snailId: string;
  /** Yaw to show it at; omitted keeps the server's. */
  facing?: number | undefined;
  /** Hides its name tag, health bar and turn marker, which would cover what is behind it. */
  bare?: boolean;
}

/** Turns chosen snails locally, ahead of what the server has echoed back. */
export class FacingOverride {
  private current: Override | null = null;

  /** Faces `snailId` along `facing` (radians) until set again; null removes the override. */
  set(override: Override | null): void {
    this.current = override;
  }

  /** The views with the override applied. */
  apply(views: SnailView[]): SnailView[] {
    const o = this.current;
    for (const v of views) {
      if (v.id !== o?.snailId) continue;
      v.facing = o.facing ?? v.facing;
      v.bare = o.bare === true;
    }
    return views;
  }
}
