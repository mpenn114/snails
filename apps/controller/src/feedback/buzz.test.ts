import { describe, expect, it } from 'vitest';
import { BUZZ, buzz } from './haptics';

describe('touch buzzes', () => {
  it('vibrates the named pattern, not under reduced motion, and never throws', () => {
    const seen: number[][] = [];
    const vibrate = (p: number[]): boolean => !!seen.push(p);
    buzz('flip', { vibrate, reducedMotion: () => false });
    buzz('flip', { vibrate, reducedMotion: () => true });
    expect(seen).toEqual([[...BUZZ.flip]]);
    expect(() =>
      buzz('press', {
        vibrate: () => {
          throw new Error('no');
        },
        reducedMotion: () => false,
      }),
    ).not.toThrow();
  });
});
