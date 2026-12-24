import { describe, expect, it } from 'vitest';
import { steepHint, SteepHintFade } from './steep-hint.js';

describe('steep ground warning', () => {
  it('shows only while crawling, lingers, and stays off during a shot', () => {
    const hint = new SteepHintFade();
    let x = 0;
    const run = (seconds: number, speed: number, blocked = false): number => {
      for (let i = 0; i < seconds * 30; i++) {
        x += speed / 30;
        hint.update(1 / 30, { id: 'a', position: { x, y: 0, z: 0 } }, blocked);
      }
      return steepHint.value.w;
    };
    expect(run(2, 0)).toBe(0);
    expect(run(0.6, 1)).toBeCloseTo(1);
    expect(run(0.8, 0)).toBeCloseTo(1);
    expect(run(0.8, 0)).toBe(0);
    expect(run(1, 1, true)).toBe(0);
  });
});
