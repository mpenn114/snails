import { describe, expect, it, vi } from 'vitest';
import { createPrewarm } from './prewarm.js';
import type { GameView } from './view.js';

describe('createPrewarm', () => {
  it('cancels its compile on dispose and never releases a later hold', async () => {
    let signal: AbortSignal | undefined;
    let finishCompile: () => void = () => undefined;
    const holdRendering = vi.fn();
    const view = {
      holdRendering,
      compile: (_extra: unknown, s?: AbortSignal) => {
        signal = s;
        return new Promise<void>((resolve) => (finishCompile = resolve));
      },
    } as unknown as GameView;
    const prewarm = createPrewarm(view, () => true);
    prewarm.updater(0.1, {} as never);
    prewarm.dispose();
    expect(signal?.aborted).toBe(true);
    await prewarm.ready;
    holdRendering.mockClear();
    finishCompile();
    await Promise.resolve();
    expect(holdRendering).not.toHaveBeenCalled();
  });
});
