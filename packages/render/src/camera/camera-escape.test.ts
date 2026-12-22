import { describe, expect, it } from 'vitest';
import { resolveOcclusion } from './camera-occlusion.js';
import type { SdfSampler } from './camera-occlusion.js';
import { poseToPosition } from './camera-pose.js';

const pose = { target: { x: 0, y: 1, z: 0 }, yaw: 0, pitch: 0.55, distance: 9 };
const opts = { escapeDistance: 4.5 };

describe('camera escape', () => {
  it('swings and rises away from a cliff right behind the snail', () => {
    // Rock everywhere at x > 0.5 (the camera's usual side), ground below y = 0.
    const cliff: SdfSampler = (x, y) => Math.min(0.5 - x, y);
    const r = resolveOcclusion(pose, cliff, opts);
    expect(r.pose.distance).toBeGreaterThanOrEqual(4.5);
    const p = poseToPosition(r.pose);
    expect(cliff(p.x, p.y, p.z)).toBeGreaterThan(0);
  });

  it('keeps the roomiest view inside a tunnel', () => {
    // A tunnel along x of radius 1.8 around the target height.
    const tunnel: SdfSampler = (_x, y, z) => 1.8 - Math.hypot(y - 1, z);
    const r = resolveOcclusion({ ...pose, yaw: Math.PI / 2 }, tunnel, opts);
    expect(r.pose.distance).toBeGreaterThanOrEqual(4.5);
    const p = poseToPosition(r.pose);
    expect(tunnel(p.x, p.y, p.z)).toBeGreaterThan(0);
  });

  it('changes nothing without the option or in the open', () => {
    const open: SdfSampler = () => 50;
    expect(resolveOcclusion(pose, open, opts).pose).toEqual(resolveOcclusion(pose, open).pose);
  });
});
