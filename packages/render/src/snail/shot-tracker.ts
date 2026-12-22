/**
 * Works out how a shot went from sim events, so the shooter can celebrate a hit or sulk about a
 * miss, and hard-hit snails get dizzy. Cosmetic only.
 */
import type { SimEvent } from '@snails/core';
import type { Reaction } from './snail-expression.js';

/** Damage from one blow at or above which the victim sees stars. */
export const DIZZY_DAMAGE = 30;

/** Tracks the shots of the running turn. */
export class ShotTracker {
  private readonly pending = new Map<string, boolean>();

  /** Feeds one event and returns any extra reactions it causes. */
  feed(e: SimEvent): Reaction[] {
    if (e.type === 'projectileFired') {
      if (!this.pending.has(e.snailId)) this.pending.set(e.snailId, false);
      return [];
    }
    if (e.type === 'snailDamaged') {
      const out: Reaction[] =
        e.amount >= DIZZY_DAMAGE ? [{ snailId: e.snailId, kind: 'dizzy', strength: 1 }] : [];
      const by = e.sourceSnailId;
      if (by && by !== e.snailId && this.pending.has(by) && !this.pending.get(by)) {
        this.pending.set(by, true);
        out.push({ snailId: by, kind: 'cheer', strength: 1 });
      }
      return out;
    }
    if (e.type === 'turnEnded') {
      const out = [...this.pending]
        .filter(([, hit]) => !hit)
        .map(([snailId]): Reaction => ({ snailId, kind: 'sad', strength: 0.9 }));
      this.pending.clear();
      return out;
    }
    return [];
  }
}
