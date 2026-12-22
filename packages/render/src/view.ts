import { LIGHTING } from './style/palette.js';
import { configureRenderer } from './style/renderer-setup.js';
import * as THREE from 'three';
import {
  applyQuality,
  qualitySettings,
  type QualitySettings,
  type QualityTier,
} from './quality.js';
import {
  createRenderLoop,
  type FrameScheduler,
  type FrameUpdater,
  type RenderLoop,
  type RendererLike,
  type RenderStateSource,
} from './render-loop.js';
import { createPostController, type PostFactory } from './post/post-controller.js';
import { createPostPipeline } from './post/post-pipeline.js';
import { createEnvironment, type Environment } from './environment/environment.js';
import type { MoodName } from './environment/mood.js';
import type { Water } from './environment/water.js';
import type { Bounds3 } from './environment/lighting.js';
import { createSceneGraph, type SceneRoots } from './scene-graph.js';

const SHADOW_TYPES = {
  pcfsoft: THREE.PCFSoftShadowMap,
  pcf: THREE.PCFShadowMap,
  basic: THREE.BasicShadowMap,
} as const;

/** Options for createGameView. */
export interface GameViewOptions {
  tier: QualityTier;
  /** Optional state source pulled each frame. */
  source?: RenderStateSource;
  /** Terrain world bounds (defaults to the core default arena). */
  terrainBounds?: Bounds3;
  /** Water surface height (defaults to the core default water level). */
  waterLevel?: number;
  /** Called once with the WebGL renderer (for `info` stats overlays). */
  onRenderer?: (renderer: THREE.WebGLRenderer) => void;
  /** Frame scheduler override (defaults to requestAnimationFrame), e.g. an fps-capped one. */
  scheduler?: FrameScheduler;
  /** Clock in ms for the frame loop (defaults to performance.now); inject for deterministic captures. */
  now?: () => number;
  /** WebGL power preference hint (iOS Safari largely ignores it). */
  powerPreference?: 'default' | 'high-performance' | 'low-power';
  /**
   * Opt in to the post-processing composer for tiers that have one (`quality.post`): the TV
   * display does, phones never do. Libraries load lazily; frames render directly until ready.
   */
  postProcessing?: boolean;
}

/** Handle to a running game view. */
export interface GameView {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  roots: SceneRoots;
  loop: RenderLoop;
  addUpdater(fn: FrameUpdater): () => void;
  setSource(source: RenderStateSource | null): void;
  resize(width: number, height: number): void;
  /** Current quality tier. */
  readonly tier: QualityTier;
  /** Current resolved quality settings (e.g. chunkBudgetMs, particleScale). */
  readonly quality: QualitySettings;
  /** Resolves true once the post chain for the current tier is active (false when none). */
  readonly postReady: Promise<boolean>;
  /** The water surface (feed it the terrain via `setTerrain` for depth tint and foam). */
  readonly water: Water;
  /** Stops drawing (updaters keep running) until released; absent in test doubles. */
  holdRendering?(held: boolean): void;
  /** Links every program of the scene and of `extra` (not added) without blocking the thread. */
  compile?(extra: THREE.Object3D): Promise<void>;
  /** Switches the cosmetic time-of-day look. */
  setMood(mood: MoodName): void;
  /** Switches tier at runtime (pixel ratio, shadow flag, draw distance); see applyQuality. */
  setTier(tier: QualityTier): void;
  dispose(): void;
}

/** Dependencies for createGameViewWith (injectable for tests). */
export interface GameViewDeps {
  tier: QualityTier;
  devicePixelRatio: number;
  renderer: RendererLike;
  scheduler: FrameScheduler;
  now: () => number;
  source?: RenderStateSource;
  terrainBounds?: Bounds3;
  waterLevel?: number;
  /** Builds the post chain for a config (enables post-processing when given). */
  createPost?: PostFactory;
}

/** Re-applies the fog range after the far plane changes, so distant terrain fades out. */
function fitFog(scene: THREE.Scene, camera: THREE.PerspectiveCamera): void {
  if (scene.fog instanceof THREE.Fog) {
    scene.fog.near = camera.far * LIGHTING.fogStartFraction;
    scene.fog.far = camera.far * LIGHTING.fogEndFraction;
  }
}

function createCamera(far: number): THREE.PerspectiveCamera {
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, far);
  camera.position.set(0, 4, 10);
  camera.lookAt(0, 0, 0);
  return camera;
}

function makeEnvironment(root: THREE.Group, deps: GameViewDeps): Environment {
  return createEnvironment(root, {
    tier: deps.tier,
    ...(deps.terrainBounds ? { bounds: deps.terrainBounds } : {}),
    ...(deps.waterLevel !== undefined ? { waterLevel: deps.waterLevel } : {}),
  });
}

/** Longest the first frame waits for shaders, ms. */
const COMPILE_TIMEOUT = 15000;

/**
 * Compiles for the path frames actually take: with a post chain the scene is drawn into a float
 * target (linear, no tone mapping), which needs different programs than the canvas.
 */
async function compileFor(
  renderer: RendererLike,
  offscreen: boolean,
  scene: THREE.Scene,
  camera: THREE.Camera,
  extra: THREE.Object3D,
): Promise<void> {
  if (!renderer.compileAsync) return;
  const target = offscreen
    ? new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType })
    : null;
  renderer.setRenderTarget?.(target);
  // Both calls gather materials synchronously, so the target can be restored straight after.
  const all = Promise.all([
    renderer.compileAsync(scene, camera),
    renderer.compileAsync(extra, camera, scene),
  ]);
  renderer.setRenderTarget?.(null);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise((resolve) => (timer = setTimeout(resolve, COMPILE_TIMEOUT)));
  await Promise.race([all, limit]);
  clearTimeout(timer);
  target?.dispose();
}

/** Builds scene, camera, lights and a started render loop from injected deps. */
export function createGameViewWith(deps: GameViewDeps): GameView {
  const q = qualitySettings(deps.tier, deps.devicePixelRatio);
  const { scene, roots } = createSceneGraph();
  const camera = createCamera(500 * q.drawDistanceScale);
  const env = makeEnvironment(roots.environment, deps);
  env.applyTo(scene);
  fitFog(scene, camera);
  const loop = createRenderLoop({
    renderer: deps.renderer,
    scene,
    camera,
    scheduler: deps.scheduler,
    now: deps.now,
    pixelRatio: q.pixelRatio,
    ...(deps.source ? { source: deps.source } : {}),
  });
  const removeEnvUpdater = loop.addUpdater(env.update);
  loop.start();
  const state = { tier: deps.tier, quality: q };
  const post = createPostController(deps, loop, scene, camera);
  return {
    water: env.water,
    get postReady() {
      return post.ready();
    },
    get tier() {
      return state.tier;
    },
    get quality() {
      return state.quality;
    },
    setMood: (mood) => env.setMood(mood),
    holdRendering: (held) => loop.hold(held && deps.renderer.compileAsync !== undefined),
    compile: async (extra) => {
      const offscreen = await post.ready();
      await compileFor(deps.renderer, offscreen, scene, camera, extra);
    },
    setTier: (tier) => {
      state.tier = tier;
      state.quality = applyQuality(deps.renderer, tier, deps.devicePixelRatio);
      post.apply(tier);
      camera.far = 500 * state.quality.drawDistanceScale;
      camera.updateProjectionMatrix();
      fitFog(scene, camera);
    },
    scene,
    camera,
    roots,
    loop,
    addUpdater: (fn) => loop.addUpdater(fn),
    setSource: (s) => loop.setSource(s),
    resize: (w, h) => {
      post.size = [w, h];
      loop.resize(w, h);
    },
    dispose: () => {
      post.dispose();
      removeEnvUpdater();
      env.dispose();
      loop.dispose();
    },
  };
}

/** Creates a WebGL renderer on a canvas, builds the view and starts rAF rendering. */
export function createGameView(canvas: HTMLCanvasElement, opts: GameViewOptions): GameView {
  const q = qualitySettings(opts.tier, window.devicePixelRatio);
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: q.antialias,
    ...(opts.powerPreference ? { powerPreference: opts.powerPreference } : {}),
  });
  configureRenderer(renderer);
  opts.onRenderer?.(renderer);
  renderer.shadowMap.enabled = q.shadows;
  renderer.shadowMap.type = SHADOW_TYPES[q.shadowType];
  const view = createGameViewWith({
    tier: opts.tier,
    devicePixelRatio: window.devicePixelRatio,
    renderer,
    scheduler: opts.scheduler ?? {
      request: (cb) => window.requestAnimationFrame(cb),
      cancel: (h) => window.cancelAnimationFrame(h),
    },
    now: opts.now ?? (() => performance.now()),
    ...(opts.postProcessing
      ? {
          createPost: (config, ctx) => createPostPipeline({ renderer, config, ...ctx }),
        }
      : {}),
    ...(opts.source ? { source: opts.source } : {}),
    ...(opts.terrainBounds ? { terrainBounds: opts.terrainBounds } : {}),
    ...(opts.waterLevel !== undefined ? { waterLevel: opts.waterLevel } : {}),
  });
  view.resize(canvas.clientWidth || 1, canvas.clientHeight || 1);
  return view;
}
