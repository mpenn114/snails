import { describe, expect, it } from 'vitest';
import { poseToPosition } from './camera-pose.js';
import { pickOffset, offsetPose, scoreView, type ViewQuery } from './viewpoint.js';

const snail = { x: 0, y: 1, z: 0 };
const pose = { target: snail, yaw: 0, pitch: 0.1, distance: 5 };
const lens = { fov: 60, aspect: 16 / 9 };
const flat = (_x: number, y: number): number => y;
/** Flat ground with a tall wall on the +x side of the snail. */
const walled = (x: number, y: number): number => (x > 2 && y < 6 ? -1 : y);

const query = (extra: Partial<ViewQuery> = {}): ViewQuery => ({
  subjects: [snail],
  sdf: flat,
  occluders: [],
  lens,
  ...extra,
});

describe('viewpoint scoring', () => {
  it('keeps the authored pose when nothing is in the way', () => {
    expect(pickOffset(pose, query(), Math.PI, null)).toEqual({ yaw: 0, pitch: 0, scale: 1 });
  });

  it('swings away from a wall between the lens and the snail', () => {
    const q = query({ sdf: walled });
    const best = offsetPose(pose, pickOffset(pose, q, Math.PI, null));
    expect(scoreView(best, q)).toBeGreaterThan(scoreView(pose, q) + 3);
    expect(poseToPosition(best).x).toBeLessThan(2);
  });

  it('looks around scenery, but not past the allowed swing', () => {
    const q = query({ occluders: [{ x: 2.5, y: 1.3, z: 0, r: 0.9 }] });
    expect(pickOffset(pose, q, Math.PI, null)).not.toEqual({ yaw: 0, pitch: 0, scale: 1 });
    expect(Math.abs(pickOffset(pose, q, 0.4, null).yaw)).toBeLessThanOrEqual(0.4);
  });
});
