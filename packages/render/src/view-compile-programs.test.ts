import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import type { RendererLike } from './render-loop.js';
import { compileFor, keepPrograms } from './view-compile.js';

describe('program warm-up', () => {
  it('resolves every program before reporting done', async () => {
    const programs = [0, 1, 2].map(() => ({
      getUniforms: vi.fn(),
      getAttributes: vi.fn(),
      usedTimes: 1,
    }));
    const renderer = {
      compile: () => new Set<THREE.Material>(),
      info: { programs },
    } as unknown as RendererLike;
    await compileFor(
      renderer,
      false,
      new THREE.Scene(),
      new THREE.PerspectiveCamera(),
      new THREE.Group(),
    );
    for (const p of programs) {
      expect(p.getUniforms).toHaveBeenCalledOnce();
      // Held beyond the match's own materials, which are disposed before the view is.
      expect(p.usedTimes).toBe(2);
    }
  });

  it('pins each program once, so it outlives its materials', () => {
    const programs = [{ usedTimes: 1 }];
    keepPrograms({ info: { programs } });
    programs.push({ usedTimes: 2 });
    keepPrograms({ info: { programs } });
    expect(programs.map((p) => p.usedTimes)).toEqual([2, 3]);
  });
});
