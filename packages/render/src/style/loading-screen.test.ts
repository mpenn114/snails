import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LOADING_LIMIT_MS, showLoadingScreen } from './loading-screen.js';

/** Just enough DOM for the loading screen: a container that holds its overlays. */
function fakeContainer() {
  const children: { className: string; remove(): void }[] = [];
  const createElement = () => {
    const part = { style: {}, textContent: '' };
    const el = {
      className: '',
      innerHTML: '',
      classList: { add: () => undefined },
      setAttribute: () => undefined,
      querySelector: () => part,
      remove: () => void children.splice(children.indexOf(el), 1),
    };
    return el;
  };
  const container = {
    ownerDocument: { createElement },
    appendChild: (el: (typeof children)[number]) => void children.push(el),
    querySelector: () => children[0] ?? null,
  } as unknown as HTMLElement;
  return { container, shown: () => children.length };
}

const task = (run: Promise<void>) => Object.assign(run, { progress: () => 0.5 });
const never = () => task(new Promise<void>(() => undefined));

describe('showLoadingScreen', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('leaves once the scene is ready', async () => {
    const { container, shown } = fakeContainer();
    showLoadingScreen(container, task(Promise.resolve()));
    await vi.advanceTimersByTimeAsync(500);
    expect(shown()).toBe(0);
    expect(vi.getTimerCount()).toBeLessThanOrEqual(1);
  });

  it('leaves even if the task never settles or fails (slow phone, lost context)', async () => {
    const stuck = fakeContainer();
    const failed = fakeContainer();
    showLoadingScreen(stuck.container, never());
    showLoadingScreen(failed.container, task(Promise.reject(new Error('lost'))));
    await vi.advanceTimersByTimeAsync(500);
    expect(failed.shown()).toBe(0);
    expect(stuck.shown()).toBe(1);
    await vi.advanceTimersByTimeAsync(LOADING_LIMIT_MS);
    expect(stuck.shown()).toBe(0);
  });

  it('never stacks screens across a rematch or reconnect', async () => {
    const { container, shown } = fakeContainer();
    showLoadingScreen(container, never());
    showLoadingScreen(container, task(Promise.resolve()));
    expect(shown()).toBe(1);
    await vi.advanceTimersByTimeAsync(500);
    expect(shown()).toBe(0);
  });
});
