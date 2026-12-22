import { describe, expect, it } from 'vitest';
import type { ClientMessage } from '@snails/protocol';
import { createTurnControls } from './turn-controls';
import { KEY_BINDINGS, stickActions } from './bindings';

function setup(category = 'projectile') {
  const sent: ClientMessage[] = [];
  let now = 0;
  let tick: (() => void) | null = null;
  const c = createTurnControls({
    send: (m) => sent.push(m),
    now: () => now,
    every: (fn) => {
      tick = fn;
      return () => (tick = null);
    },
    weapon: () => ({ id: 'w', name: 'W', ammo: 'infinite', category }),
  });
  c.setActive(true);
  /** Moves the clock in 50 ms gauge refreshes, as a live page does. */
  const advance = (ms: number): void => {
    for (let left = ms; left > 0; left -= 50) {
      now += Math.min(left, 50);
      tick?.();
    }
  };
  return { c, sent, advance };
}

describe('local turn controls', () => {
  it('charges while fire is held and shoots on release', () => {
    const { c, sent, advance } = setup();
    c.press('fire');
    advance(900);
    c.release('fire');
    expect(sent.at(-1)).toEqual({ type: 'fire' });
    const aim = sent.at(-2) as { type: string; power: number };
    expect(aim.type).toBe('aim');
    expect(aim.power).toBeCloseTo(0.5);
  });

  it('sends move only when the held keys change', () => {
    const { c, sent } = setup();
    c.press('forward');
    c.tick(0.05);
    c.press('turnLeft');
    c.release('turnLeft');
    c.release('forward');
    expect(sent).toEqual([
      { type: 'move', direction: 'right', turn: 0 },
      { type: 'move', direction: 'right', turn: 1 },
      { type: 'move', direction: 'right', turn: 0 },
      { type: 'move', direction: 'stop', turn: 0 },
    ]);
  });

  it('ignores input off turn and aims with drags on turn', () => {
    const { c, sent } = setup();
    c.setActive(false);
    c.press('jump');
    c.drag(0, -50);
    expect(sent).toEqual([]);
    c.setActive(true);
    c.drag(0, -50);
    expect(c.angle).toBeGreaterThan(Math.PI / 4);
  });

  it('maps keys and sticks to actions', () => {
    expect(KEY_BINDINGS['Digit3']).toBe('slot3');
    expect(KEY_BINDINGS['Space']).toBe('jump');
    expect(stickActions([-1, -1, 0, 1])).toEqual(['turnLeft', 'forward', 'aimDown']);
    expect(stickActions([0.1, 0, 0, 0])).toEqual([]);
  });
});
