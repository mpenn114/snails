import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import type { RendererLike } from './render-loop.js';
import { compileFor } from './view-compile.js';

type Program = { isReady(): boolean } | undefined;

/** A renderer whose programs are whatever `program` says now; three's own wait never settles. */
function fake(program: () => Program, lost = () => false): RendererLike {
  const material = new THREE.MeshBasicMaterial();
  return {
    compile: () => new Set([material]),
    // What three does once a material is disposed mid-wait: throws in a timer, never settles.
    compileAsync: () => new Promise(() => undefined),
    properties: { get: () => ({ currentProgram: program() }) },
    getContext: () => ({ isContextLost: lost }),
    setRenderTarget: () => undefined,
  } as unknown as RendererLike;
}

const start = (renderer: RendererLike, signal?: AbortSignal) => {
  let settled = false;
  const extra = new THREE.Group();
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera();
  void compileFor(renderer, false, scene, camera, extra, signal).then(() => (settled = true));
  return () => settled;
};

describe('compileFor', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('waits for the programs to link', async () => {
    let ready = false;
    const settled = start(fake(() => ({ isReady: () => ready })));
    await vi.advanceTimersByTimeAsync(100);
    expect(settled()).toBe(false);
    ready = true;
    await vi.advanceTimersByTimeAsync(20);
    expect(settled()).toBe(true);
  });

  it('settles when a material loses its program (disposed by a teardown)', async () => {
    let program: Program = { isReady: () => false };
    const settled = start(fake(() => program));
    await vi.advanceTimersByTimeAsync(50);
    program = undefined;
    await vi.advanceTimersByTimeAsync(20);
    expect(settled()).toBe(true);
  });

  it('settles as soon as it is cancelled', async () => {
    const cancel = new AbortController();
    const settled = start(
      fake(() => ({ isReady: () => false })),
      cancel.signal,
    );
    cancel.abort();
    await vi.advanceTimersByTimeAsync(0);
    expect(settled()).toBe(true);
  });

  it('gives up on a lost context, and after a few seconds in any case', async () => {
    const never = () => ({ isReady: () => false });
    const lost = start(fake(never, () => true));
    const stuck = start(fake(never));
    await vi.advanceTimersByTimeAsync(20);
    expect(lost()).toBe(true);
    await vi.advanceTimersByTimeAsync(4000);
    expect(stuck()).toBe(true);
  });
});
