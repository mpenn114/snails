import type * as THREE from 'three';
import type { GameSnapshot } from '@snails/core';
import type { FrameRenderer } from './post/post-pipeline.js';

/** What the loop reads each frame: the latest sim snapshot and interpolation alpha. */
export interface RenderState {
  snapshot: GameSnapshot;
  /** Fraction (0..1) between previous and current sim tick. */
  alpha: number;
}

/** Injectable source of render state. */
export interface RenderStateSource {
  /** Latest state, or null if nothing is available yet. */
  getState(): RenderState | null;
}

/**
 * Per-frame system. `dt` is render-clock seconds since the previous frame (slowed by hit-stop
 * and slow motion); `realDt` is the true elapsed time, for cameras and interface.
 */
export type FrameUpdater = (dt: number, state: RenderState | null, realDt?: number) => void;

/** Minimal renderer surface (WebGLRenderer satisfies it). */
export interface RendererLike {
  render(scene: THREE.Scene, camera: THREE.Camera): void;
  setSize(width: number, height: number, updateStyle?: boolean): void;
  setPixelRatio(ratio: number): void;
  setViewport?(x: number, y: number, width: number, height: number): void;
  setScissor?(x: number, y: number, width: number, height: number): void;
  setScissorTest?(enabled: boolean): void;
  dispose(): void;
  /** Compiles the programs of `scene` ahead of use (WebGLRenderer has these two). */
  compileAsync?(
    scene: THREE.Object3D,
    camera: THREE.Camera,
    target?: THREE.Scene,
  ): Promise<unknown>;
  setRenderTarget?(target: THREE.WebGLRenderTarget | null): void;
}

/** Frame scheduler (requestAnimationFrame-like). Returns a cancel handle. */
export interface FrameScheduler {
  request(cb: (timeMs: number) => void): number;
  cancel(handle: number): void;
}

/** Dependencies of a render loop. */
export interface RenderLoopDeps {
  renderer: RendererLike;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  scheduler: FrameScheduler;
  /** Clock in milliseconds. */
  now: () => number;
  pixelRatio: number;
  source?: RenderStateSource;
}

/** Main-thread time split of the last frames (ms); render = JS cost of `renderer.render`. */
export interface LoopTimings {
  /** Last frame's updater time. */
  updateMs: number;
  /** Last frame's render-call time (CPU side only; GPU work is asynchronous). */
  renderMs: number;
  /** Exponential moving average of `updateMs`. */
  avgUpdateMs: number;
  /** Exponential moving average of `renderMs`. */
  avgRenderMs: number;
}

/** Controllable frame loop. */
export interface RenderLoop {
  /** Per-frame CPU timings, for profiling overlays. */
  readonly timings: Readonly<LoopTimings>;
  /** Registers a per-frame updater; returns an unregister function. */
  addUpdater(fn: FrameUpdater): () => void;
  /** Warps the render clock: maps real seconds to scene seconds (null restores real time). */
  setTimeScale(warp: ((realDt: number) => number) | null): void;
  /** Replaces the state source. */
  setSource(source: RenderStateSource | null): void;
  /**
   * Routes frames through a post-processing chain instead of `renderer.render` (null restores
   * direct rendering). The loop disposes the chain on `dispose` and when it is replaced.
   */
  setPost(post: FrameRenderer | null): void;
  /** Draws a second small view over each frame (null or a null result draws none). */
  setInset?(inset: (() => InsetView | null) | null): void;
  /** While held, updaters run but nothing is drawn (used while shaders compile). */
  hold(held: boolean): void;
  /** Starts pulling frames (no-op if running or disposed). */
  start(): void;
  /** Halts frame scheduling. */
  stop(): void;
  readonly running: boolean;
  /** Resizes the renderer and camera aspect. */
  resize(width: number, height: number): void;
  /** Stops, drops updaters and disposes the renderer. */
  dispose(): void;
}

/** A second view: its camera and where it sits (fractions from the left and top). */
export interface InsetView {
  camera: THREE.Camera;
  rect: { x: number; y: number; w: number; h: number };
}

/** Largest dt passed to updaters, to survive tab stalls. */
export const MAX_FRAME_DT = 0.25;

function recordTimings(t: LoopTimings, updateMs: number, renderMs: number): void {
  t.updateMs = updateMs;
  t.renderMs = renderMs;
  t.avgUpdateMs += (updateMs - t.avgUpdateMs) * 0.1;
  t.avgRenderMs += (renderMs - t.avgRenderMs) * 0.1;
}

function fitCamera(camera: THREE.PerspectiveCamera, width: number, height: number): void {
  camera.aspect = width / Math.max(1, height);
  camera.updateProjectionMatrix();
}

/** Holds the optional post chain of a loop and keeps it sized. */
class PostSlot {
  chain: FrameRenderer | null = null;
  private size: [number, number] | null = null;
  private closed = false;
  inset: (() => InsetView | null) | null = null;

  set(next: FrameRenderer | null): void {
    if (this.chain && this.chain !== next) this.chain.dispose();
    if (this.closed) {
      next?.dispose();
      this.chain = null;
      return;
    }
    this.chain = next;
    if (next && this.size) next.setSize(this.size[0], this.size[1]);
  }

  /** Draws a frame through the chain, or directly without one. */
  draw(to: Pick<RenderLoopDeps, 'renderer' | 'scene' | 'camera'>, dt: number): void {
    if (this.chain) this.chain.render(dt);
    else to.renderer.render(to.scene, to.camera);
    this.drawInset(to);
  }

  private drawInset(to: Pick<RenderLoopDeps, 'renderer' | 'scene'>): void {
    const view = this.inset?.();
    const r = to.renderer;
    if (!view || !this.size || !r.setViewport || !r.setScissor || !r.setScissorTest) return;
    const [width, height] = this.size;
    const { x, y, w, h } = view.rect;
    const box = [x * width, (1 - y - h) * height, w * width, h * height] as const;
    r.setScissorTest(true);
    r.setScissor(...box);
    r.setViewport(...box);
    r.render(to.scene, view.camera);
    r.setScissorTest(false);
    r.setViewport(0, 0, width, height);
  }

  resize(width: number, height: number): void {
    this.size = [width, height];
    this.chain?.setSize(width, height);
  }

  close(): void {
    this.closed = true;
    this.chain?.dispose();
    this.chain = null;
  }
}

function resizeFrame(deps: RenderLoopDeps, post: PostSlot, width: number, height: number): void {
  deps.renderer.setSize(width, height, false);
  post.resize(width, height);
  fitCamera(deps.camera, width, height);
}

/** Runs every updater; the true frame time is passed only when the clock is warped. */
function runUpdaters(
  updaters: ReadonlySet<FrameUpdater>,
  dt: number,
  state: RenderState | null,
  realDt: number | null,
): void {
  for (const u of updaters) {
    if (realDt === null) u(dt, state);
    else u(dt, state, realDt);
  }
}

/** Creates a render loop; call start() to begin pulling frames. */
export function createRenderLoop(deps: RenderLoopDeps): RenderLoop {
  const { renderer, scheduler, now } = deps;
  const updaters = new Set<FrameUpdater>();
  let source: RenderStateSource | null = deps.source ?? null;
  let handle: number | null = null;
  let last = 0;
  let disposed = false,
    held = false;
  const post = new PostSlot();
  let warp: ((realDt: number) => number) | null = null;
  const timings: LoopTimings = { updateMs: 0, renderMs: 0, avgUpdateMs: 0, avgRenderMs: 0 };
  renderer.setPixelRatio(deps.pixelRatio);
  const frame = (): void => {
    handle = scheduler.request(frame);
    const t = now();
    const realDt = Math.min(MAX_FRAME_DT, Math.max(0, (t - last) / 1000));
    last = t;
    const dt = warp ? warp(realDt) : realDt;
    const state = source?.getState() ?? null;
    runUpdaters(updaters, dt, state, warp ? realDt : null);
    const t1 = now();
    if (!held) post.draw(deps, dt);
    recordTimings(timings, t1 - t, now() - t1);
  };
  const stop = (): void => {
    if (handle !== null) scheduler.cancel(handle);
    handle = null;
  };
  return {
    timings,
    addUpdater(fn) {
      updaters.add(fn);
      return () => void updaters.delete(fn);
    },
    setSource: (s) => void (source = s),
    setTimeScale: (fn) => void (warp = fn),
    start() {
      if (disposed || handle !== null) return;
      last = now();
      handle = scheduler.request(frame);
    },
    stop,
    setPost: (next) => post.set(next),
    setInset: (inset) => void (post.inset = inset),
    hold: (v) => void (held = v),
    get running() {
      return handle !== null;
    },
    resize: (width, height) => resizeFrame(deps, post, width, height),
    dispose() {
      if (disposed) return;
      disposed = true;
      stop();
      updaters.clear();
      source = null;
      post.close();
      renderer.dispose();
    },
  };
}
