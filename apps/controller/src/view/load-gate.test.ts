import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GATE_LIMIT_MS, closeLoadGate, openLoadGate, whenLoaded } from './load-gate';

describe('load gate', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    openLoadGate();
    vi.useRealTimers();
  });

  it('runs at once when open, and after loading when shut', () => {
    const fn = vi.fn();
    whenLoaded(fn);
    closeLoadGate();
    whenLoaded(fn);
    expect(fn).toHaveBeenCalledTimes(1);
    openLoadGate();
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('drops what an abandoned match queued, and never stays shut', () => {
    const old = vi.fn();
    const next = vi.fn();
    closeLoadGate();
    whenLoaded(old);
    closeLoadGate();
    whenLoaded(next);
    vi.advanceTimersByTime(GATE_LIMIT_MS);
    expect(old).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledTimes(1);
  });
});
