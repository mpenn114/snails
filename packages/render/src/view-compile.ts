import * as THREE from 'three';
import type { RendererLike } from './render-loop.js';

/** Longest the first frame waits for shaders, ms. */
const COMPILE_TIMEOUT = 15000;

/**
 * Compiles for the path frames actually take: with a post chain the scene is drawn into a float
 * target (linear, no tone mapping), which needs different programs than the canvas.
 */
export async function compileFor(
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
