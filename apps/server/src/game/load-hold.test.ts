import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LoadHold } from './load-hold.js';

function hold(ids: string[], capMs = 8000) {
  const go = vi.fn();
  const waiting = new Set(ids);
  const h = new LoadHold(() => [...waiting], go, { capMs });
  h.check();
  return { h, go, waiting };
}

describe('LoadHold', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('starts as soon as everyone is ready, once', () => {
    const { h, go } = hold(['tv', 'ann']);
    h.loaded('tv');
    expect(go).not.toHaveBeenCalled();
    h.loaded('ann');
    h.loaded('ann');
    vi.advanceTimersByTime(20_000);
    expect(go).toHaveBeenCalledTimes(1);
  });

  it('starts at the cap when someone never reports', () => {
    const { h, go } = hold(['tv', 'ann']);
    h.loaded('tv');
    vi.advanceTimersByTime(7999);
    expect(go).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(go).toHaveBeenCalledTimes(1);
    expect(h.holding).toBe(false);
  });

  it('stops waiting for a client that drops', () => {
    const { h, go, waiting } = hold(['tv', 'ann']);
    h.loaded('tv');
    waiting.delete('ann');
    h.check();
    expect(go).toHaveBeenCalledTimes(1);
  });

  it('never waits with nobody to wait for, or with no cap', () => {
    expect(hold([]).go).toHaveBeenCalledTimes(1);
    expect(hold(['tv'], 0).go).toHaveBeenCalledTimes(1);
  });

  it('does not start a stopped match (rematch)', () => {
    const { h, go } = hold(['tv']);
    h.cancel();
    h.loaded('tv');
    vi.advanceTimersByTime(20_000);
    expect(go).not.toHaveBeenCalled();
  });
});
