/** Frame times of the last few seconds, for the on-screen overlay. */
export class FrameMeter {
  private frames: { t: number; dt: number }[] = [];

  constructor(private readonly windowMs = 10_000) {}

  /** Records one frame that took `dtMs`, seen at `nowMs`. */
  push(dtMs: number, nowMs: number): void {
    this.frames.push({ t: nowMs, dt: dtMs });
    while (this.frames.length > 1 && this.frames[0]!.t < nowMs - this.windowMs) this.frames.shift();
  }

  /** Average frames per second and the worst single frame (ms) in the window. */
  stats(): { fps: number; worstMs: number } {
    const total = this.frames.reduce((n, f) => n + f.dt, 0);
    return {
      fps: total > 0 ? (this.frames.length * 1000) / total : 0,
      worstMs: this.frames.reduce((m, f) => Math.max(m, f.dt), 0),
    };
  }
}
