import { describe, expect, it } from 'vitest';
import { stickSpeed } from './stick-speed';

describe('stick speed', () => {
  it('crawls gently near the centre and flat out at the rim', () => {
    expect(stickSpeed(10, 60, 10)).toBe(0.3);
    expect(stickSpeed(35, 60, 10)).toBe(0.5);
    expect(stickSpeed(60, 60, 10)).toBe(1);
    expect(stickSpeed(400, 60, 10)).toBe(1);
  });
});
