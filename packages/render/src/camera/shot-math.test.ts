import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { poseToPosition } from './camera-pose.js';
import { fitPoints, keepAboveWater, sideYaw } from './shot-math.js';

describe('shot math', () => {
  it('fits every point inside the safe area of the screen', () => {
    const points = [
      { x: -20, y: 5, z: 3 },
      { x: 25, y: 18, z: -4 },
      { x: 0, y: 2, z: 10 },
    ];
    const lens = { fov: 60, aspect: 16 / 9 };
    const o = { yaw: 1.1, pitch: 0.3, lens, minDistance: 5, maxDistance: 500 };
    const pose = fitPoints(points, o);
    const cam = new THREE.PerspectiveCamera(lens.fov, lens.aspect, 0.1, 1000);
    cam.position.copy(poseToPosition(pose) as THREE.Vector3);
    cam.lookAt(pose.target.x, pose.target.y, pose.target.z);
    cam.updateMatrixWorld();
    for (const p of points) {
      const n = new THREE.Vector3(p.x, p.y, p.z).project(cam);
      expect(Math.abs(n.x)).toBeLessThanOrEqual(0.7);
      expect(Math.abs(n.y)).toBeLessThanOrEqual(0.7);
    }
  });

  it('puts the two sides on opposite sides of the axis', () => {
    const a = { x: 0, y: 0, z: 0 };
    const b = { x: 10, y: 0, z: 0 };
    expect(Math.sin(sideYaw(a, b, 1))).toBeGreaterThan(0);
    expect(Math.sin(sideYaw(a, b, -1))).toBeLessThan(0);
  });

  it('keeps the camera above the water', () => {
    const pose = { target: { x: 0, y: 2, z: 0 }, yaw: 0, pitch: -0.2, distance: 10 };
    expect(poseToPosition(keepAboveWater(pose, 2)).y).toBeGreaterThanOrEqual(2.99);
  });
});
