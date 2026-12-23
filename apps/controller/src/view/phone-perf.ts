import { createPerfOverlay, detectGpu, FrameMeter, overlayLines } from '@snails/render';
import { safeStorage } from '../platform/ios';
import { LEVEL_KEY, pinnedRung, WAITING_FPS, type PhoneQuality } from './phone-quality';
import { QUALITY_LADDER, QualityGovernor, type QualityLevel } from './quality-governor';

/** How long after a turn starts the quality may go back up, ms. */
const BETWEEN_TURNS_MS = 2500;

/** What the overlay reads from the renderer. */
export interface PerfRenderer {
  info: { render: { calls: number; triangles: number } };
  domElement: { width: number; height: number };
}

/** The phone's quality state: ladder rung, player's setting, frame cap and overlay. */
export class PhonePerf {
  readonly governor: QualityGovernor;
  private readonly meter = new FrameMeter();
  private overlay: ReturnType<typeof createPerfOverlay> | null = null;
  private pinned: number | null = null;
  private waiting = false;
  private turnAt = 0;
  private shownAt = 0;
  private gpu: string | null = null;
  private readonly storage = safeStorage();

  constructor(private readonly now: () => number) {
    const stored = Number(this.storage?.getItem(LEVEL_KEY) ?? 0);
    this.governor = new QualityGovernor({
      startLevel: Number.isInteger(stored) ? stored : 0,
    });
  }

  /** The rung to draw with. */
  get settings(): QualityLevel {
    if (this.pinned === null || this.governor.batterySaver) return this.governor.settings;
    return QUALITY_LADDER[this.pinned]!;
  }

  /** 60 fps at most, 30 while somebody else plays or where the rung says so. */
  get maxFps(): number {
    if (this.waiting) return WAITING_FPS;
    return this.governor.fpsCap || this.settings.fpsCap || 60;
  }

  setQuality(quality: PhoneQuality): void {
    this.pinned = pinnedRung(quality);
    this.governor.resetWindow(this.now());
  }

  /** A turn started; `mine` when this phone's player commands it. */
  turnStarted(mine: boolean): void {
    this.waiting = !mine;
    this.turnAt = this.now();
  }

  setOverlay(on: boolean): void {
    if (on === (this.overlay !== null)) return;
    this.overlay?.remove();
    this.overlay = on ? createPerfOverlay(document) : null;
    this.shownAt = 0;
  }

  /** Records a frame; true when the rung changed. */
  frame(dtMs: number, gl: PerfRenderer | null, jsMs = 0): boolean {
    const now = this.now();
    this.meter.push(dtMs, now);
    if (this.overlay && gl && now - this.shownAt >= 500) this.show(gl, now, jsMs);
    // Frames held back to 30 on purpose say nothing about the phone.
    if (this.waiting || this.pinned !== null) return false;
    const change = this.governor.pushFrame(dtMs, now, now - this.turnAt < BETWEEN_TURNS_MS);
    if (change) this.storage?.setItem(LEVEL_KEY, String(change.level));
    return change !== null;
  }

  dispose(): void {
    this.setOverlay(false);
  }

  private show(gl: PerfRenderer, now: number, jsMs: number): void {
    this.shownAt = now;
    this.gpu ??= detectGpu(document) ?? 'GPU name hidden by the browser';
    this.overlay?.show(
      overlayLines({
        gpu: this.gpu,
        quality: this.pinned === null ? `auto ${this.governor.level}` : 'manual',
        scale: this.settings.pixelRatioScale,
        width: gl.domElement.width,
        height: gl.domElement.height,
        ...this.meter.stats(),
        jsMs,
        calls: gl.info.render.calls,
        triangles: gl.info.render.triangles,
      }),
    );
  }
}
