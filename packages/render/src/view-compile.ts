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
    await resolvePrograms(renderer, signal);
    // Now, not at teardown: a match disposes its materials (freeing programs) before its view.
    if (renderer.info?.programs)
      keepPrograms({ info: { programs: renderer.info.programs as object[] } });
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

/** Longest the program loop runs before handing the thread back, ms. */
const SLICE_MS = 30;

/** What the warm-up asks of a linked program; asking blocks until it has linked. */
interface Program {
  getUniforms(): unknown;
  getAttributes(): unknown;
}

/**
 * Takes each program's first-use cost a few at a time. Without this the first frame waits for
 * every link at once: seconds in one task where the browser cannot compile in parallel.
 */
async function resolvePrograms(renderer: RendererLike, signal?: AbortSignal): Promise<void> {
  let since = performance.now();
  for (const program of [...(renderer.info?.programs ?? [])] as Program[]) {
    if (signal?.aborted || renderer.getContext?.().isContextLost()) return;
    program.getUniforms();
    program.getAttributes();
    if (performance.now() - since < SLICE_MS) continue;
    await new Promise((resolve) => setTimeout(resolve, 0));
    since = performance.now();
  }
}

const pinned = new WeakSet<object>();

/**
 * Adds a use to every program, so disposing a match's materials does not destroy it: the next
 * match finds it in the cache instead of compiling and linking it again.
 */
export function keepPrograms(renderer: { info: { programs: object[] | null } }): void {
  for (const program of (renderer.info.programs ?? []) as { usedTimes: number }[]) {
    if (pinned.has(program)) continue;
    pinned.add(program);
    program.usedTimes += 1;
  }
}
