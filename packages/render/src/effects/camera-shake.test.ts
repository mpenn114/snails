import { describe, expect, it } from 'vitest';
import { CameraShake, SHAKE_MAX_OFFSET, type ShakeOffset } from './camera-shake.js';

const out = (): ShakeOffset => ({ x: 0, y: 0, z: 0, roll: 0 });

describe('CameraShake', () => {
  it('bigger and nearer blasts add more trauma', () => {
    expect(CameraShake.traumaFor(5, 5)).toBeGreaterThan(CameraShake.traumaFor(2, 5));
    expect(CameraShake.traumaFor(5, 5)).toBeGreaterThan(CameraShake.traumaFor(5, 60));
    expect(CameraShake.traumaFor(5, 200)).toBeLessThan(0.02);
  });
  it('accumulates, caps at 1 and decays to calm', () => {
    const s = new CameraShake();
    for (let i = 0; i < 6; i++) s.addBlast(6, 0, 0, 0, 0, 0, 5);
    expect(s.level).toBe(1);
    for (let i = 0; i < 120; i++) s.update(1 / 60);
    expect(s.level).toBe(0);
    const o = s.sample(out());
    expect(o.x).toBe(0);
    expect(o.roll).toBe(0);
  });
  it('stays within the max offset and moves while shaking', () => {
    const s = new CameraShake();
    s.addBlast(8, 0, 0, 0, 0, 0, 3);
    let moved = false;
    const o = out();
    for (let i = 0; i < 20; i++) {
      s.update(1 / 60);
      s.sample(o);
      expect(Math.abs(o.x)).toBeLessThanOrEqual(SHAKE_MAX_OFFSET * 1.5 + 1e-9);
      if (Math.abs(o.x) > 0.01) moved = true;
    }
    expect(moved).toBe(true);
  });
  it('reduced motion (scale 0) never shakes', () => {
    const s = new CameraShake(0);
    s.addBlast(8, 0, 0, 0, 0, 0, 3);
    expect(s.level).toBe(0);
    const o = s.sample(out());
    expect(o.x + o.y + o.z + o.roll).toBe(0);
    s.setScale(1);
    s.addBlast(8, 0, 0, 0, 0, 0, 3);
    s.setScale(0);
    expect(s.level).toBe(0);
  });
});
