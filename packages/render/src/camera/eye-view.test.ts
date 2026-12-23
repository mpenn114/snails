import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  EYE_HEIGHT,
  EyeCamera,
  eyeFov,
  eyePosition,
  hidesView,
  lookDirection,
} from './eye-view.js';

const snail = { x: 10, y: 5, z: 10 };

describe('snail-eye view', () => {
  it('looks exactly along the launch direction from eye height', () => {
    const camera = new THREE.PerspectiveCamera(50, 2);
    const eyes = new EyeCamera();
    eyes.set({ position: snail, facing: 1.1, angle: 0.4 });
    eyes.update(camera, 1);
    const forward = camera.getWorldDirection(new THREE.Vector3());
    const want = lookDirection(1.1, 0.4);
    expect(forward.x).toBeCloseTo(want.x);
    expect(forward.y).toBeCloseTo(want.y);
    expect(forward.z).toBeCloseTo(want.z);
    expect(camera.position.y).toBeCloseTo(snail.y + EYE_HEIGHT);
    expect(camera.fov).toBeCloseTo(eyeFov(2));
  });

  it('eases out again and gives the near plane back', () => {
    const camera = new THREE.PerspectiveCamera(50, 0.5, 2);
    const eyes = new EyeCamera();
    eyes.set({ position: snail, facing: 0, angle: 0 });
    eyes.update(camera, 0.1);
    expect(eyes.amount).toBeGreaterThan(0);
    expect(eyes.amount).toBeLessThan(1);
    eyes.set(null);
    eyes.update(camera, 1);
    expect(camera.near).toBe(2);
  });

  it('lifts out of rock and other snails', () => {
    const aim = { position: snail, facing: 0, angle: 0 };
    const rock = eyePosition(aim, { isSolid: (p) => p.y < 7 });
    expect(rock.y).toBeGreaterThanOrEqual(7);
    const crowd = eyePosition(aim, { others: [{ x: 10.5, y: 5, z: 10 }] });
    // A snail a couple of metres ahead is shown see-through instead.
    expect(hidesView(aim, { x: 12, y: 5, z: 10 })).toBe(true);
    expect(hidesView(aim, { x: 8, y: 5, z: 10 })).toBe(false);
    expect(crowd.y).toBeGreaterThanOrEqual(5 + 1.7);
  });

  it('is taller on a portrait screen', () => {
    expect(eyeFov(0.46)).toBeGreaterThan(eyeFov(2.16));
  });

  it('shows the aim direction 28% from the top, held sideways', () => {
    const camera = new THREE.PerspectiveCamera(50, 2);
    const eyes = new EyeCamera();
    eyes.set({ position: snail, facing: 0, angle: 0.3 });
    eyes.update(camera, 1);
    const d = lookDirection(0, 0.3);
    const seen = new THREE.Vector3(d.x, d.y, d.z).multiplyScalar(10).add(camera.position);
    seen.project(camera);
    expect(seen.x).toBeCloseTo(0);
    expect((1 - seen.y) / 2).toBeCloseTo(0.28);
  });

  it('stays in the eyes a moment after letting go', () => {
    const camera = new THREE.PerspectiveCamera(50, 2);
    const eyes = new EyeCamera();
    eyes.set({ position: snail, facing: 0, angle: 0 });
    eyes.update(camera, 1);
    eyes.set(null, {}, 0.5);
    eyes.update(camera, 0.4);
    expect(eyes.amount).toBe(1);
    eyes.update(camera, 0.2);
    eyes.update(camera, 0.2);
    expect(eyes.amount).toBeLessThan(1);
  });
});
