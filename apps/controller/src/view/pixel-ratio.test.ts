import { describe, expect, it } from 'vitest';
import { phonePixelRatio } from './pixel-ratio';

describe('phonePixelRatio', () => {
  it('renders natively up to 1.75x and scales down with the governor', () => {
    expect(phonePixelRatio(1, 1)).toBe(1);
    expect(phonePixelRatio(3, 1)).toBe(1.75);
    expect(phonePixelRatio(3, 0.55)).toBeCloseTo(0.9625);
  });
});
