import { describe, expect, it } from 'vitest';
import type { ClientMessage } from '@snails/protocol';
import { createTurnControls } from './turn-controls';

const setup = () => {
  const sent: ClientMessage[] = [];
  const controls = createTurnControls({
    send: (m) => sent.push(m),
    now: () => 0,
    every: () => () => {},
    weapon: () => undefined,
  });
  controls.setActive(true);
  return { sent, controls };
};

describe('turn controls', () => {
  it('sets power with the wheel and fires with it at once', () => {
    const { sent, controls } = setup();
    controls.adjust(0.2);
    controls.press('shoot');
    expect(controls.level).toBeCloseTo(0.8);
    expect(sent.at(-1)).toEqual({ type: 'fire' });
    expect(sent.filter((m) => m.type === 'aim').at(-1)).toMatchObject({ power: controls.level });
  });

  it('keeps power within range and ignores input out of turn', () => {
    const { sent, controls } = setup();
    controls.adjust(5);
    expect(controls.level).toBe(1);
    controls.setActive(false);
    sent.length = 0;
    controls.adjust(-0.5);
    controls.press('shoot');
    expect(sent).toEqual([]);
  });
});
