import { Vector4 } from 'three';

/**
 * Where to warn about ground too steep to climb: xyz is the active snail, w the strength (0 = off).
 * One uniform shared by every terrain material, since a page shows one match.
 */
export const steepHint = { value: new Vector4(0, 0, 0, 0) };

/** Seconds to fade in or out, and to stay after the snail stops. */
const FADE = 0.3;
const LINGER = 1;
/** Slower than this (m/s) is standing still. */
const CRAWL = 0.2;

interface Steered {
  id: string;
  position: { x: number; y: number; z: number };
  grounded?: boolean;
}

/**
 * Shows the warning tint round the active snail only while it is being crawled about: never at
 * a standstill, during a shot or in a replay.
 */
export class SteepHintFade {
  private last: { id: string; x: number; z: number } | null = null;
  private linger = 0;
  private level = 0;

  update(dt: number, snail: Steered | undefined, blocked: boolean): void {
    const p = snail?.position;
    const same = p && this.last?.id === snail.id ? this.last : null;
    if (same && dt > 0 && Math.hypot(p!.x - same.x, p!.z - same.z) > CRAWL * dt)
      this.linger = LINGER;
    else this.linger = Math.max(0, this.linger - dt);
    // The next player's intro starts clean: nothing lingers from the last one.
    if (this.last && this.last.id !== snail?.id) this.linger = this.level = 0;
    this.last = p ? { id: snail.id, x: p.x, z: p.z } : null;
    if (blocked || !p) this.linger = 0;
    const step = dt / FADE;
    const goal = this.linger > 0 ? 1 : 0;
    this.level = blocked ? 0 : this.level + Math.max(-step, Math.min(step, goal - this.level));
    if (p) steepHint.value.set(p.x, p.y, p.z, this.level);
    else steepHint.value.w = 0;
  }
}
