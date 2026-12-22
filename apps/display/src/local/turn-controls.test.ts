import { describe, expect, it } from 'vitest';
import type { ClientMessage } from '@snails/protocol';
import { createTurnControls } from './turn-controls';
import { KEY_BINDINGS, stickActions } from './bindings';

function setup(category = 'projectile') {
  const sent: ClientMessage[] = [];
  let now = 0;
  const c = createTurnControls({
    send: (m) => sent.push(m),
    now: () => now,
    every: () => () => {},
    weapon: () => ({ id: 'w', name: 'W', ammo: 'infinite', category }),
  });
  c.setActive(true);
  return { c, sent, advance: (ms: number) => (now += ms) };
}

describe('local turn controls', () => {
  it('charges while fire is held and shoots on release', () => {
    const { c, sent, advance } = setup();
    c.press('fire');
    advance(900);
    c.release('fire');
    expect(sent.map((m) => m.type)).toEqual(['aim', 'fire']);
    expect(sent[0]).toMatchObject({ power: 0.5 });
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
