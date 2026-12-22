import { afterEach, describe, expect, it, vi } from 'vitest';
import { FLIP_HOLD_MS, wireJumpButton } from './jump-button';

function setup(): { send(type: string, e?: object): void; calls: string[] } {
  const handlers = new Map<string, (e: object) => void>();
  const button = {
    addEventListener: (t: string, fn: (e: object) => void) => handlers.set(t, fn),
    removeEventListener: (t: string) => handlers.delete(t),
    classList: { add: () => {}, remove: () => {} },
  } as unknown as HTMLElement;
  const calls: string[] = [];
  wireJumpButton(button, {
    jump: () => calls.push('jump'),
    backflip: () => calls.push('flip'),
  });
  const send = (type: string, e: object = {}): void =>
    handlers.get(type)?.({ pointerId: 1, clientX: 0, clientY: 0, detail: 1, ...e });
  return { send, calls };
}

describe('jump button', () => {
  afterEach(() => vi.useRealTimers());

  it('jumps on a tap and on keyboard activation', () => {
    vi.useFakeTimers();
    const { send, calls } = setup();
    send('pointerdown');
    send('pointerup');
    send('click');
    send('click', { detail: 0 });
    vi.advanceTimersByTime(1000);
    expect(calls).toEqual(['jump', 'jump']);
  });

  it('backflips once on a hold or a swipe', () => {
    vi.useFakeTimers();
    const { send, calls } = setup();
    send('pointerdown');
    vi.advanceTimersByTime(FLIP_HOLD_MS);
    send('pointerup');
    send('pointerdown');
    send('pointermove', { clientX: -40 });
    send('pointerup');
    expect(calls).toEqual(['flip', 'flip']);
  });
});
