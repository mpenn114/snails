import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CACHED_REFRESH_FRAMES, MIN_REDRAW_FRAMES, createShadowSchedule } from './shadow-cache.js';

function setup(staticShadows: boolean) {
  const roots = {
    terrain: new THREE.Group(),
    entities: new THREE.Group(),
    effects: new THREE.Group(),
  };
  const snail = new THREE.Mesh(new THREE.BoxGeometry());
  snail.castShadow = true;
  const snails = new THREE.Group().add(snail);
  snails.name = 'snails';
  roots.entities.add(snails);
  const map = { autoUpdate: true, needsUpdate: false };
  const step = createShadowSchedule({ quality: { shadows: true, staticShadows }, roots }, map);
  /** Runs one frame and reports whether it redrew the shadows. */
  const frame = (every = 1): boolean => {
    map.needsUpdate = false;
    step(every);
    return map.needsUpdate;
  };
  return { roots, snail, map, frame };
}

describe('shadow schedule', () => {
  it('redraws cached shadows only when the ground changes, without the moving snails', () => {
    const { roots, snail, map, frame } = setup(true);
    expect(frame()).toBe(true);
    expect(map.autoUpdate).toBe(false);
    expect(snail.castShadow).toBe(false);
    for (let i = 1; i < CACHED_REFRESH_FRAMES; i++) expect(frame()).toBe(false);
    expect(frame()).toBe(true);
    roots.terrain.add(new THREE.Mesh(new THREE.BoxGeometry()));
    // Not at once: a stream of remeshed chunks must not redraw the map every frame.
    let waited = 0;
    while (!frame()) waited++;
    expect(waited).toBe(MIN_REDRAW_FRAMES - 1);
    expect(frame()).toBe(false);
  });

  it('draws live shadows at the rate asked, snails included', () => {
    const { snail, frame } = setup(false);
    expect([frame(), frame()]).toEqual([true, true]);
    expect([frame(3), frame(3), frame(3)].filter(Boolean)).toHaveLength(1);
    expect(snail.castShadow).toBe(true);
  });
});
