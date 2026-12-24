import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { FrameMeter } from './frame-meter.js';
import { LadderGovernor } from './ladder-governor.js';
import { overlayLines } from './perf-overlay.js';
import { BUDGET_LADDER, thinInstances } from './render-budget.js';

function run(g: LadderGovernor<(typeof BUDGET_LADDER)[number]>, ms: number, dt: number, up = true) {
  const start = run.clock;
  while (run.clock - start < ms) g.pushFrame(dt, (run.clock += dt), up);
}
run.clock = 0;

describe('adaptive quality', () => {
  it('gives up resolution first and never below 60%', () => {
    expect(BUDGET_LADDER[1]!.resolution).toBeLessThan(1);
    expect(BUDGET_LADDER[1]!.shadowEvery).toBe(1);
    expect(Math.min(...BUDGET_LADDER.map((r) => r.resolution))).toBe(0.6);
  });

  it('steps down on slow frames and back up only when allowed', () => {
    const g = new LadderGovernor({ ladder: BUDGET_LADDER, startLevel: 2 });
    run(g, 2100, 40);
    expect(g.level).toBe(3);
    run(g, 40_000, 16, false);
    expect(g.level).toBe(3);
    run(g, 100, 16);
    expect(g.level).toBe(2);
  });

  it('steps down on a short run of slow frames, not on a lone hitch', () => {
    const g = new LadderGovernor({ ladder: BUDGET_LADDER });
    run(g, 3000, 16);
    g.pushFrame(200, (run.clock += 200));
    run(g, 300, 16);
    expect(g.level).toBe(0);
    for (let i = 0; i < 12; i++) g.pushFrame(33, (run.clock += 33));
    expect(g.level).toBe(1);
  });

  it('starts on the remembered rung, clamped to the ladder', () => {
    expect(new LadderGovernor({ ladder: BUDGET_LADDER, startLevel: 99 }).level).toBe(
      BUDGET_LADDER.length - 1,
    );
  });
});

describe('frame-time overlay', () => {
  it('reports the worst frame of the last ten seconds only', () => {
    const m = new FrameMeter();
    m.push(500, 1000);
    m.push(20, 12_000);
    m.push(40, 12_040);
    expect(m.stats().worstMs).toBe(40);
    expect(m.stats().fps).toBeCloseTo(33.3, 0);
  });

  it('names the GPU, scale, draw calls and worst frame', () => {
    const text = overlayLines({
      gpu: 'Intel UHD',
      quality: 'auto 2 (medium)',
      scale: 0.72,
      width: 1382,
      height: 778,
      fps: 58.6,
      worstMs: 41.2,
      jsMs: 6.25,
      calls: 210,
      triangles: 512_000,
    }).join('\n');
    for (const bit of ['FPS 59', 'worst 41 ms', 'JS 6.3 ms', 'scale 72%', 'draws 210', 'Intel UHD'])
      expect(text).toContain(bit);
  });
});

describe('thinning grass', () => {
  it('draws a share of marked meshes and can restore them', () => {
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.Material(), 100);
    mesh.userData['thinnable'] = true;
    const root = new THREE.Group().add(mesh);
    thinInstances(root, 0.3);
    expect(mesh.count).toBe(30);
    thinInstances(root, 1);
    expect(mesh.count).toBe(100);
  });
});
