import { SdfGrid } from '@snails/core';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createEnvironment } from './environment.js';
import { MOODS, MOOD_NAMES, moodForSeed, moodSeedFromGrid, parseMood } from './mood.js';
import { createNoiseTexture, shoreDistance } from './water-maps.js';
import { paintClouds, paintGarden } from './sky-textures.js';

describe('moods', () => {
  it('is a pure function of the seed with daytime moods most common', () => {
    const count: Record<string, number> = {};
    for (let s = 0; s < 2000; s++) {
      expect(moodForSeed(s)).toBe(moodForSeed(s));
      count[moodForSeed(s)] = (count[moodForSeed(s)] ?? 0) + 1;
    }
    expect(Object.keys(count).sort()).toEqual([...MOOD_NAMES].sort());
    expect(count['noon']! + count['morning']!).toBeGreaterThan(1200);
    expect(count['dusk']!).toBeLessThan(count['golden']!);
  });
  it('derives the same number from equal terrain', () => {
    const a = new SdfGrid(16, 16, 16, 1, 1, 16);
    const b = new SdfGrid(16, 16, 16, 1, 1, 16);
    expect(moodSeedFromGrid(a)).toBe(moodSeedFromGrid(b));
    b.data[0] = 0.5;
    expect(moodSeedFromGrid(a)).not.toBe(moodSeedFromGrid(b));
  });
  it('parses mood names', () => {
    expect(parseMood('dusk')).toBe('dusk');
    expect(parseMood('midnight')).toBeUndefined();
    expect(parseMood(null)).toBeUndefined();
  });
  it('switches the whole environment, fireflies only at dusk', () => {
    const root = new THREE.Group();
    const env = createEnvironment(root, { tier: 'mobile' });
    const scene = new THREE.Scene();
    env.applyTo(scene);
    env.setMood('dusk');
    expect(env.mood).toBe('dusk');
    expect(scene.fog?.color.getHex()).toBe(MOODS.dusk.haze);
    expect(root.getObjectByName('fireflies')?.visible).toBe(true);
    env.setMood('noon');
    expect(root.getObjectByName('fireflies')?.visible).toBe(false);
    env.dispose();
  });
});

describe('procedural textures', () => {
  it('measures distance to the nearest dry column', () => {
    const heights = new Float32Array([5, 0, 0, 0]);
    const d = shoreDistance({ width: 4, depth: 1, heights }, 2, 0.5);
    expect([...d]).toEqual([0, 0.5, 1, 1.5]);
  });
  it('paints clouds, a garden and tileable noise', () => {
    const covered = (data: Uint8Array, ch: number): number =>
      data.filter((v, i) => i % 4 === ch && v > 128).length;
    expect(covered(paintClouds(512, 80).data, 3)).toBeGreaterThan(100);
    expect(covered(paintGarden(512, 32).data, 0)).toBeGreaterThan(100);
    const noise = createNoiseTexture(64);
    expect(noise.image.width).toBe(64);
    noise.dispose();
  });
});
