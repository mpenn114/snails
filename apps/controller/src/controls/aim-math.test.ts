import { describe, expect, it } from 'vitest';
import { dragAim, dragGain, turnAim, wrapYaw } from './aim-math';

describe('aim math', () => {
  it('drags finer when slow and further when quick', () => {
    expect(dragGain(0.05)).toBeLessThan(dragGain(0.7));
    expect(dragGain(0.7)).toBeCloseTo(1);
    expect(dragGain(5)).toBeLessThan(2);
  });

  it('turns both ways with one drag: right is a lower yaw, up is a higher angle', () => {
    const out = dragAim({ angle: 0, facing: 0 }, 100, -50, 100, 400);
    expect(out.facing).toBeLessThan(0);
    expect(out.angle).toBeGreaterThan(0);
  });

  it('clamps the elevation and wraps the yaw', () => {
    expect(turnAim({ angle: 1.5, facing: 0 }, 0, 1).angle).toBeCloseTo(Math.PI / 2);
    expect(wrapYaw(Math.PI + 0.1)).toBeCloseTo(-Math.PI + 0.1);
  });
});
