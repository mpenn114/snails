import { describe, expect, it } from 'vitest';
import { phonePixelRatio } from './pixel-ratio';

describe('phonePixelRatio', () => {
  it('renders natively up to 2x and scales down with the governor', () => {
    expect(phonePixelRatio(1, 1)).toBe(1);
    expect(phonePixelRatio(3, 1)).toBe(2);
    expect(phonePixelRatio(3, 0.55)).toBeCloseTo(1.1);
  });
});
