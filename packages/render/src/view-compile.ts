import * as THREE from 'three';
import type { RendererLike } from './render-loop.js';

/** Longest the first frame waits for shaders, ms. Anything still unlinked compiles on use. */
const COMPILE_TIMEOUT = 4000;
const POLL_MS = 10;

/**
 * Compiles for the path frames actually take: with a post chain the scene is drawn into a float
 * target (linear, no tone mapping), which needs different programs than the canvas. Resolves
 * when linked, cancelled, the context is lost or time runs out; it never rejects or hangs.
 */
export async function compileFor(
  renderer: RendererLike,
  offscreen: boolean,
  scene: THREE.Scene,
  camera: THREE.Camera,
  extra: THREE.Object3D,
  signal?: AbortSignal,
): Promise<void> {
  if (!renderer.compile || signal?.aborted) return;
  const target = offscreen
    ? new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType })
    : null;
  try {
    renderer.setRenderTarget?.(target);
    const materials = new Set([
      ...renderer.compile(scene, camera),
      ...renderer.compile(extra, camera, scene),
    ]);
    renderer.setRenderTarget?.(null);
    await linked(renderer, materials, signal);
  } catch {
    // A warm-up is only an optimisation: programs then compile on first use.
    renderer.setRenderTarget?.(null);
  } finally {
    target?.dispose();
  }
}

/**
 * Our own version of three's `compileAsync` wait: its timer throws (and never resolves) when a
 * material is disposed before its program links, as happens on quit or rematch.
 */
function linked(
  renderer: RendererLike,
  materials: Set<THREE.Material>,
  signal: AbortSignal | undefined,
): Promise<void> {
  return new Promise((resolve) => {
    let waited = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const done = (): void => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', done);
      resolve();
    };
    const pending = (m: THREE.Material): boolean => {
      const props = renderer.properties?.get(m) as
        { currentProgram?: { isReady(): boolean } } | undefined;
      return props?.currentProgram !== undefined && !props.currentProgram.isReady();
    };
    const check = (): void => {
      const lost = renderer.getContext?.().isContextLost() ?? false;
      for (const m of materials) if (!pending(m)) materials.delete(m);
      if (lost || materials.size === 0 || waited >= COMPILE_TIMEOUT) return done();
      waited += POLL_MS;
      timer = setTimeout(check, POLL_MS);
    };
    signal?.addEventListener('abort', done);
    // Never in the same task: the browser has had no chance to link anything yet.
    timer = setTimeout(check, POLL_MS);
  });
}
