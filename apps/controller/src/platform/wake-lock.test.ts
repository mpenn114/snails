import { describe, expect, it } from 'vitest';
import { keepScreenOn } from './wake-lock';

describe('screen wake lock', () => {
  it('asks once, asks again after the page was hidden, and releases', async () => {
    const handlers = new Map<string, () => void>();
    const doc = {
      visibilityState: 'visible',
      addEventListener: (t: string, fn: () => void) => handlers.set(t, fn),
      removeEventListener: (t: string) => handlers.delete(t),
    };
    let asked = 0;
    let released = 0;
    const nav = {
      wakeLock: {
        request: () => {
          asked++;
          return Promise.resolve({ release: async () => void released++ });
        },
      },
    };
    const stop = keepScreenOn(doc, nav);
    await Promise.resolve();
    handlers.get('pointerup')?.();
    expect(asked).toBe(1);
    doc.visibilityState = 'hidden';
    handlers.get('visibilitychange')?.();
    doc.visibilityState = 'visible';
    handlers.get('visibilitychange')?.();
    expect(asked).toBe(2);
    await Promise.resolve();
    stop();
    expect(released).toBe(1);
  });

  it('does nothing without wake lock support', () => {
    const doc = {
      visibilityState: 'visible',
      addEventListener: () => {},
      removeEventListener: () => {},
    };
    expect(() => keepScreenOn(doc, {})()).not.toThrow();
  });
});
