import type * as THREE from 'three';
import { detectGpu } from '../quality.js';
import type { GameView } from '../view.js';
import { FrameMeter } from './frame-meter.js';
import { LadderGovernor } from './ladder-governor.js';
import { createPerfOverlay, overlayLines } from './perf-overlay.js';
import { BUDGET_LADDER, type RenderBudget } from './render-budget.js';

/** localStorage key of the rung this machine last settled on. */
export const LEVEL_KEY = 'snails.quality-level';
/** How long after a turn starts the quality may go back up, ms. */
const BETWEEN_TURNS_MS = 2500;
const OVERLAY_EVERY_MS = 500;

/** Options of {@link createTvPerf}. */
export interface TvPerfOptions {
  doc: Document;
  now: () => number;
  storage?: Pick<Storage, 'getItem' | 'setItem'> | undefined;
  /** True for the Auto quality setting; false pins full quality of the chosen tier. */
  auto: boolean;
}

/** Adaptive quality and the frame-time overlay of the TV. */
export interface TvPerf {
  /** Call for every view built (one per match). */
  attach(view: GameView, gl: THREE.WebGLRenderer): void;
  setAuto(auto: boolean): void;
  /** A turn has just started: a safe moment to step quality up. */
  turnStarted(): void;
  toggleOverlay(): void;
}

function storedLevel(storage: TvPerfOptions['storage']): number {
  const n = Number(storage?.getItem(LEVEL_KEY) ?? 0);
  return Number.isInteger(n) ? n : 0;
}

class TvPerfControl implements TvPerf {
  private readonly governor: LadderGovernor<RenderBudget>;
  private readonly meter = new FrameMeter();
  private overlay: ReturnType<typeof createPerfOverlay> | null = null;
  private current: { view: GameView; gl: THREE.WebGLRenderer } | null = null;
  private auto: boolean;
  private turnAt = 0;
  private last = 0;
  private shownAt = 0;
  private gpu: string | null = null;

  constructor(private readonly opts: TvPerfOptions) {
    this.auto = opts.auto;
    this.governor = new LadderGovernor({
      ladder: BUDGET_LADDER,
      startLevel: storedLevel(opts.storage),
    });
  }

  private get budget(): RenderBudget {
    return this.auto ? this.governor.settings : BUDGET_LADDER[0]!;
  }

  attach(view: GameView, gl: THREE.WebGLRenderer): void {
    this.current = { view, gl };
    // Count the whole frame, not only the last post pass.
    gl.info.autoReset = false;
    this.governor.resetWindow(this.opts.now());
    this.last = 0;
    view.setBudget?.(this.budget);
    view.addUpdater(() => this.frame(view, gl));
  }

  setAuto(auto: boolean): void {
    this.auto = auto;
    this.governor.resetWindow(this.opts.now());
    this.current?.view.setBudget?.(this.budget);
  }

  turnStarted(): void {
    this.turnAt = this.opts.now();
  }

  toggleOverlay(): void {
    if (this.overlay) {
      this.overlay.remove();
      this.overlay = null;
    } else this.overlay = createPerfOverlay(this.opts.doc);
    this.shownAt = 0;
  }

  private frame(view: GameView, gl: THREE.WebGLRenderer): void {
    const now = this.opts.now();
    const dt = this.last ? now - this.last : 0;
    this.last = now;
    const { calls, triangles } = gl.info.render;
    gl.info.reset();
    // A hidden tab or a load stall says nothing about how fast the machine draws.
    if (dt <= 0 || dt > 1000 || this.opts.doc.hidden) return;
    this.meter.push(dt, now);
    if (this.auto) this.adapt(view, dt, now);
    if (!this.overlay || now - this.shownAt < OVERLAY_EVERY_MS) return;
    this.shownAt = now;
    this.gpu ??= detectGpu(this.opts.doc) ?? 'GPU name hidden by the browser';
    this.overlay.show(overlayLines(this.stats(view, gl, calls, triangles)));
  }

  private stats(view: GameView, gl: THREE.WebGLRenderer, calls: number, triangles: number) {
    const canvas = gl.domElement;
    return {
      gpu: this.gpu ?? '',
      quality: `${this.auto ? `auto ${this.governor.level}` : 'manual'} (${view.tier})`,
      scale: this.budget.resolution,
      width: canvas.width,
      height: canvas.height,
      ...this.meter.stats(),
      jsMs: view.loop.timings.avgUpdateMs + view.loop.timings.avgRenderMs,
      calls,
      triangles,
    };
  }

  private adapt(view: GameView, dt: number, now: number): void {
    const change = this.governor.pushFrame(dt, now, now - this.turnAt < BETWEEN_TURNS_MS);
    if (!change) return;
    view.setBudget?.(change.settings);
    this.opts.storage?.setItem(LEVEL_KEY, String(change.level));
  }
}

/** Creates the TV's adaptive quality controller. */
export function createTvPerf(opts: TvPerfOptions): TvPerf {
  return new TvPerfControl(opts);
}
