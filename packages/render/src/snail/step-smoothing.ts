/**
 * Spreads a sudden step of a crawling snail (a ledge taken in one tick) over a few frames. Cosmetic:
 * the drawn snail trails the simulated one by a few centimetres and catches up.
 */
import type { TiltVec } from './terrain-tilt.js';

/** Fastest a grounded snail is drawn moving of its own accord (m/s). */
const CRAWL_LIMIT = 2.2;
/** Speed at which the drawn snail catches up (m/s). */
const CATCH_UP = 0.8;
/** A move further than this (m) in one frame is a teleport and is shown as one. */
const TELEPORT = 1;

/** Remembers how far each snail is drawn behind its simulated place. */
export class StepSmoother {
  private readonly last = new Map<string, { at: TiltVec; lag: TiltVec }>();

  /** How far (m) from `at` to draw snail `id` this frame; zero in the air. */
  lag(id: string, at: TiltVec, grounded: boolean, dt: number): TiltVec {
    const s = this.last.get(id);
    const lag = s?.lag ?? { x: 0, y: 0, z: 0 };
    if (s && dt > 0) {
      const d = { x: at.x - s.at.x, y: at.y - s.at.y, z: at.z - s.at.z };
      const len = Math.hypot(d.x, d.y, d.z);
      const excess = grounded && len < TELEPORT ? Math.max(0, 1 - (CRAWL_LIMIT * dt) / len) : 0;
      lag.x -= d.x * excess;
      lag.y -= d.y * excess;
      lag.z -= d.z * excess;
      const behind = Math.hypot(lag.x, lag.y, lag.z);
      const keep = behind > 0 ? Math.max(0, 1 - (CATCH_UP * dt) / behind) : 0;
      lag.x *= keep;
      lag.y *= keep;
      lag.z *= keep;
    }
    this.last.set(id, { at: { x: at.x, y: at.y, z: at.z }, lag });
    return lag;
  }

  /** Drops a removed snail. */
  forget(id: string): void {
    this.last.delete(id);
  }
}
