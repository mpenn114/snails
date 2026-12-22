/** Longest the render clock may fall behind the server, in seconds. */
export const MAX_LAG = 1.2;
/** Speed at which the render clock catches up once nothing is slowing it. */
export const CATCH_UP = 1.35;
/** Hit-stop for a damaging blast and for a kill, seconds. */
export const HIT_STOP = 0.06;
export const KILL_STOP = 0.11;

/**
 * Warps the render clock only (hit-stop and slow motion). The simulation never sees it; the time
 * lost is paid back by playing a little faster afterwards.
 */
export class TimeWarp {
  private stopLeft = 0;
  private slowLeft = 0;
  private slowScale = 1;
  private behind = 0;

  /** Seconds the render clock is behind real time. */
  get lag(): number {
    return this.behind;
  }

  /** Current speed of the render clock (1 = real time). */
  get scale(): number {
    if (this.stopLeft > 0) return 0;
    if (this.slowLeft > 0) return this.slowScale;
    return this.behind > 0 ? CATCH_UP : 1;
  }

  /** Freezes the picture for `seconds` (the longest request wins). */
  freeze(seconds: number): void {
    this.stopLeft = Math.max(this.stopLeft, seconds);
  }

  /** Plays at `scale` for `seconds` of real time once any freeze has ended. */
  slow(scale: number, seconds: number): void {
    this.slowScale = scale;
    this.slowLeft = Math.max(this.slowLeft, seconds);
  }

  /** Clears every effect and the accumulated lag. */
  reset(): void {
    this.stopLeft = this.slowLeft = this.behind = 0;
  }

  /** Advances by `dt` real seconds and returns the seconds of render time that passed. */
  advance(dt: number): number {
    const speed = this.scale;
    if (this.stopLeft > 0) this.stopLeft = Math.max(0, this.stopLeft - dt);
    else if (this.slowLeft > 0) this.slowLeft = Math.max(0, this.slowLeft - dt);
    let out = dt * speed;
    if (out > dt) out = Math.min(out, dt + this.behind);
    this.behind = Math.min(MAX_LAG, Math.max(0, this.behind + dt - out));
    return out;
  }
}
