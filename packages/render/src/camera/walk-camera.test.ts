import { describe, expect, it } from 'vitest';
import { createMatch, type Vec3 } from '@snails/core';
import { pullOutOfRock } from './camera-occlusion.js';
import { snailSeen, WalkCamera } from './walk-camera.js';

/** Every standing spot of a canyon (the top ground of each column on a grid, with headroom). */
function canyon(seed: number) {
  const { sim } = createMatch({
    seed,
    teams: [
      { id: 'a', name: 'A', colour: '#f00', snailNames: ['A1'] },
      { id: 'b', name: 'B', colour: '#00f', snailNames: ['B1'] },
    ],
    weapons: [],
    terrain: { style: 'canyon' as never },
    settings: { crates: 'off' },
  });
  const sdf = (x: number, y: number, z: number): number => sim.terrain.sampleLinear({ x, y, z });
  const size = sim.terrain.worldSize();
  const spots: Vec3[] = [];
  for (let x = 4; x < size.x - 4; x += 2)
    for (let z = 4; z < size.z - 4; z += 2)
      for (let y = sim.state.terrain.waterLevel + 0.5; y < size.y - 2; y += 0.25)
        if (sdf(x, y - 0.25, z) < 0 && sdf(x, y, z) >= 0 && sdf(x, y + 1.2, z) > 0.3)
          spots.push({ x, y, z });
  return { sdf, spots };
}

describe('the phone movement camera in canyons', () => {
  it('keeps the lens out of rock and the snail in sight from nearly every spot', () => {
    let total = 0;
    let buried = 0;
    let hidden = 0;
    for (const seed of [1, 2, 3]) {
      const { sdf, spots } = canyon(seed);
      for (const [i, at] of spots.entries()) {
        const facing = (i % 8) * (Math.PI / 4);
        const pose = new WalkCamera().update(1 / 30, { position: at, facing }, sdf);
        const h = Math.cos(pose.pitch) * pose.distance;
        const raw = {
          x: pose.target.x + Math.cos(pose.yaw) * h,
          y: pose.target.y + Math.sin(pose.pitch) * pose.distance,
          z: pose.target.z + Math.sin(pose.yaw) * h,
        };
        // The rig's last guard, as on screen.
        const eye = pullOutOfRock(pose.target, raw, sdf);
        total++;
        if (sdf(eye.x, eye.y, eye.z) < 0.1) buried++;
        if (snailSeen(pose, at, sdf) < 0.5) hidden++;
      }
    }
    console.log(`walk camera: ${total} spots, ${buried} buried, ${hidden} hidden`);
    expect(buried / total).toBeLessThan(0.005);
    expect(hidden / total).toBeLessThan(0.02);
  });

  it('does not swing when the snail turns a corner or doubles back', () => {
    const open = (): number => 10;
    const camera = new WalkCamera();
    const position = { x: 0, y: 0, z: 0 };
    let last = camera.update(1 / 30, { position, facing: 0 }, open).yaw;
    let fastest = 0;
    for (let i = 0; i < 180; i++) {
      // Wobble, then turn about.
      const facing = i < 60 ? Math.sin(i / 3) * 0.25 : Math.PI;
      const { yaw } = camera.update(1 / 30, { position, facing }, open);
      if (i < 60) expect(yaw).toBe(last);
      fastest = Math.max(fastest, Math.abs(yaw - last) * 30);
      last = yaw;
    }
    expect(fastest).toBeLessThanOrEqual(1.11);
  });
});
