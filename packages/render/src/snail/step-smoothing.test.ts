import { describe, expect, it } from 'vitest';
import { StepSmoother } from './step-smoothing.js';

const DT = 1 / 60;
const at = (x: number, y = 0) => ({ x, y, z: 0 });

/** Where the snail is drawn (x, y) after each of the positions in turn. */
function drawn(path: { x: number; y: number; z: number }[], grounded = true) {
  const s = new StepSmoother();
  return path.map((p) => {
    const lag = s.lag('a', p, grounded, DT);
    return { x: p.x + lag.x, y: p.y + lag.y };
  });
}

describe('step smoothing', () => {
  it('leaves ordinary crawling alone', () => {
    const out = drawn([at(0), at(0.025), at(0.05)]);
    expect(out[2]!.x).toBeCloseTo(0.05);
  });

  it('spreads a ledge taken in one frame over several, and catches up', () => {
    const out = drawn([at(0), ...Array.from({ length: 60 }, () => at(0, 0.4))]);
    expect(out[1]!.y).toBeLessThan(0.06);
    for (let i = 2; i < out.length; i++) {
      expect(out[i]!.y - out[i - 1]!.y).toBeGreaterThanOrEqual(0);
      expect(out[i]!.y - out[i - 1]!.y).toBeLessThan(0.02);
    }
    expect(out[out.length - 1]!.y).toBeCloseTo(0.4);
  });

  it('shows a teleport and a flight as they are', () => {
    expect(drawn([at(0), at(5)])[1]!.x).toBe(5);
    expect(drawn([at(0), at(0.4)], false)[1]!.x).toBeCloseTo(0.4);
  });

  it('forgets a removed snail', () => {
    const s = new StepSmoother();
    s.lag('a', at(0), true, DT);
    s.forget('a');
    expect(s.lag('a', at(0.5), true, DT)).toEqual({ x: 0, y: 0, z: 0 });
  });
});
