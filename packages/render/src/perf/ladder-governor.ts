/** Governor tuning. */
export interface GovernorOptions<L> {
  /** Rungs from best to cheapest. */
  ladder: readonly L[];
  /** Rung to start on, e.g. the one remembered for this machine (default 0). */
  startLevel?: number;
  /** Target frame rate when uncapped (default 60). */
  targetFps?: number;
  /** Rolling window of frame times in ms (default 2000). */
  windowMs?: number;
  /** p90 above budget times this steps down (default 1.25). */
  downFactor?: number;
  /** p90 at or below budget times this counts as headroom (default 1.1). */
  upFactor?: number;
  /** Sustained headroom required before stepping up, ms (default 15000). */
  upAfterMs?: number;
  /** A step down within this time after a step up doubles the next step-up wait (default 30000). */
  flapWindowMs?: number;
  /** This many slow frames in a row step down even if the window's p90 still looks fine. */
  runFrames?: number;
}

/** Result of a level change. */
export interface LevelChange<L> {
  level: number;
  settings: L;
}

/** Returns the p-th percentile (0..1) of values using the nearest-rank method. */
export function percentile(values: readonly number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1));
  return sorted[idx] ?? 0;
}

/**
 * Pure adaptive-quality controller. Feed it frame times; it steps down the ladder when the rolling
 * p90 misses the frame budget and steps back up after sustained headroom, with hysteresis
 * (separate thresholds, a cooldown that needs a fresh full window, and exponential back-off after
 * a step-up that had to be undone). Battery saver pins the lowest rung.
 */
export class LadderGovernor<L extends { fpsCap: number }> {
  private levelIdx: number;
  private saver = false;
  private samples: { t: number; dt: number }[] = [];
  private headroomSince: number | null = null;
  private windowStart = 0;
  private upWaitMultiplier = 1;
  private slowRun = 0;
  private lastUpAt = -Infinity;
  private readonly o: Required<GovernorOptions<L>>;
  private readonly lowest: number;

  constructor(options: GovernorOptions<L>) {
    this.lowest = options.ladder.length - 1;
    this.levelIdx = Math.min(this.lowest, Math.max(0, options.startLevel ?? 0));
    this.o = {
      ladder: options.ladder,
      startLevel: this.levelIdx,
      targetFps: options.targetFps ?? 60,
      windowMs: options.windowMs ?? 2000,
      downFactor: options.downFactor ?? 1.25,
      upFactor: options.upFactor ?? 1.1,
      upAfterMs: options.upAfterMs ?? 15000,
      flapWindowMs: options.flapWindowMs ?? 30000,
      runFrames: options.runFrames ?? 12,
    };
  }

  /** Current ladder index. */
  get level(): number {
    return this.levelIdx;
  }

  /** Current level settings (lowest rung while battery saver is on). */
  get settings(): L {
    return this.o.ladder[this.saver ? this.lowest : this.levelIdx]!;
  }

  /** Effective fps cap: 30 under battery saver, else the level's cap (0 = uncapped). */
  get fpsCap(): number {
    return this.saver ? 30 : this.settings.fpsCap;
  }

  /** Whether battery saver is on. */
  get batterySaver(): boolean {
    return this.saver;
  }

  /** Enables or disables battery saver; returns the level change to apply, if any. */
  setBatterySaver(on: boolean, nowMs: number): LevelChange<L> | null {
    if (on === this.saver) return null;
    this.saver = on;
    this.resetWindow(nowMs);
    return this.change();
  }

  /** Forgets collected samples (call after the page was hidden). */
  resetWindow(nowMs: number): void {
    this.samples = [];
    this.headroomSince = null;
    this.slowRun = 0;
    this.windowStart = nowMs;
  }

  /**
   * Records one frame time (ms between frames) observed at `nowMs`. Returns the new level when
   * a step happened, else null. Steps up only when `mayStepUp` (e.g. between turns).
   */
  pushFrame(dtMs: number, nowMs: number, mayStepUp = true): LevelChange<L> | null {
    if (this.saver) return null;
    this.samples.push({ t: nowMs, dt: dtMs });
    const cutoff = nowMs - this.o.windowMs;
    while (this.samples.length > 0 && (this.samples[0]?.t ?? 0) < cutoff) this.samples.shift();
    const cap = this.settings.fpsCap;
    const budget = 1000 / (cap > 0 ? Math.min(cap, this.o.targetFps) : this.o.targetFps);
    // A burst of effects is too short to move the p90 of the window, but long enough to see.
    this.slowRun = dtMs > budget * this.o.downFactor ? this.slowRun + 1 : 0;
    // Too few frames (after a pause) say nothing.
    if (nowMs - this.windowStart < this.o.windowMs || this.samples.length < 15) return null;
    const p90 = percentile(
      this.samples.map((s) => s.dt),
      0.9,
    );
    if (this.slowRun >= this.o.runFrames) return this.stepDown(nowMs);
    if (p90 > budget * this.o.downFactor) return this.stepDown(nowMs);
    if (p90 <= budget * this.o.upFactor) return this.considerStepUp(nowMs, mayStepUp);
    this.headroomSince = null;
    return null;
  }

  private stepDown(nowMs: number): LevelChange<L> | null {
    if (nowMs - this.lastUpAt < this.o.flapWindowMs) {
      this.upWaitMultiplier = Math.min(8, this.upWaitMultiplier * 2);
    }
    this.headroomSince = null;
    if (this.levelIdx >= this.lowest) return null;
    this.levelIdx++;
    this.resetWindow(nowMs);
    return this.change();
  }

  private considerStepUp(nowMs: number, allowed: boolean): LevelChange<L> | null {
    if (this.levelIdx === 0) return null;
    this.headroomSince ??= nowMs;
    if (nowMs - this.headroomSince < this.o.upAfterMs * this.upWaitMultiplier) return null;
    if (!allowed) return null;
    this.levelIdx--;
    this.lastUpAt = nowMs;
    this.resetWindow(nowMs);
    return this.change();
  }

  private change(): LevelChange<L> {
    return { level: this.saver ? this.lowest : this.levelIdx, settings: this.settings };
  }
}
