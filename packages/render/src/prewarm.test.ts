import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPrewarm } from './prewarm.js';
import type { GameView } from './view.js';

const built = { idle: true, progress: 1 };
const building = { idle: false, progress: 0.2 };

function fakeView(compile: (signal?: AbortSignal) => Promise<void>) {
  const holdRendering = vi.fn();
  const view = {
    holdRendering,
    compile: (_extra: unknown, signal?: AbortSignal) => compile(signal),
  } as unknown as GameView;
  return { view, holdRendering };
}

const watch = (ready: Promise<void>): (() => boolean) => {
  let done = false;
  void ready.then(() => (done = true));
  return () => done;
};

const never = (): Promise<void> => new Promise(() => undefined);

describe('createPrewarm', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('releases after real time even if no frame ever runs (lost context)', async () => {
    const { view, holdRendering } = fakeView(never);
    const done = watch(createPrewarm(view, building).ready);
    await vi.advanceTimersByTimeAsync(12_000);
    expect(done()).toBe(true);
    expect(holdRendering).toHaveBeenLastCalledWith(false);
  });

  it('releases a slow phone whose frame clock lags and whose compile never ends', async () => {
    const { view } = fakeView(never);
    const prewarm = createPrewarm(view, building);
    const done = watch(prewarm.ready);
    // Two frames a second, each counted as at most 0.1 s; no snapshot yet (late join).
    for (let i = 0; i < 24; i++) {
      prewarm.updater(0.1, null);
      await vi.advanceTimersByTimeAsync(500);
    }
    expect(done()).toBe(true);
  });

  it('releases when compiling fails', async () => {
    const { view } = fakeView(() => Promise.reject(new Error('no context')));
    const prewarm = createPrewarm(view, built);
    const done = watch(prewarm.ready);
    prewarm.updater(0.1, {} as never);
    await vi.advanceTimersByTimeAsync(0);
    expect(done()).toBe(true);
  });

  it('cancels on an instant rematch and never releases a later hold', async () => {
    let signal: AbortSignal | undefined;
    let finishCompile: () => void = () => undefined;
    const { view, holdRendering } = fakeView((s) => {
      signal = s;
      return new Promise<void>((resolve) => (finishCompile = resolve));
    });
    const prewarm = createPrewarm(view, built);
    prewarm.updater(0.1, {} as never);
    prewarm.dispose();
    expect(signal?.aborted).toBe(true);
    await prewarm.ready;
    holdRendering.mockClear();
    finishCompile();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(holdRendering).not.toHaveBeenCalled();
  });
});
