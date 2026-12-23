import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ControllerClient } from '../net/client';
import { createAimStore } from './aim-store';
import { wireFireButton } from './fire-button';

/** A phone drawing next to nothing: animation frames are asked for and never run. */
const frames = vi.fn();

const element = (): HTMLElement =>
  Object.assign(new EventTarget(), {
    classList: { toggle: () => false, add: () => undefined, remove: () => undefined },
    querySelector: () => null,
    setPointerCapture: () => undefined,
  }) as unknown as HTMLElement;

const pointer = (type: string): Event => Object.assign(new Event(type), { pointerId: 1 });

beforeEach(() => {
  vi.stubGlobal('window', new EventTarget());
  vi.stubGlobal('requestAnimationFrame', frames);
});
afterEach(() => vi.unstubAllGlobals());

describe('tap to fire', () => {
  it('sends the set power and fire straight from the pointer events', () => {
    const sent: unknown[] = [];
    const store = createAimStore();
    const button = element();
    wireFireButton({
      button,
      gauge: element(),
      client: { send: (m: unknown) => sent.push(m) } as unknown as ControllerClient,
      aim: { angle: () => 0.5, power: () => 0.62, facing: () => 1.25 },
      store,
      needsCharge: () => true,
      classic: () => false,
    });
    store.setAimMode(true);
    button.dispatchEvent(pointer('pointerdown'));
    button.dispatchEvent(pointer('pointerup'));
    expect(sent).toEqual([
      { type: 'aim', angle: 0.5, power: 0.62, facing: 1.25 },
      { type: 'fire' },
    ]);
    expect(frames).not.toHaveBeenCalled();
  });
});
