import { describe, expect, it } from 'vitest';
import { SLOTS, hudMarkup, windowStart, type HudState } from './hud-view';

const state = (over: Partial<HudState> = {}): HudState => ({
  status: 'Your turn',
  colour: '#f00',
  seconds: 30,
  mine: true,
  weapons: [{ weapon: { id: 'a', name: 'A<b>', ammo: 'infinite' }, stock: Infinity }],
  selected: 'a',
  angle: 0.5,
  power: null,
  ...over,
});

describe('local control HUD', () => {
  it('keeps the selected weapon on screen', () => {
    expect(windowStart(20, 0)).toBe(0);
    expect(windowStart(20, 19)).toBe(20 - SLOTS);
    expect(windowStart(4, 3)).toBe(0);
  });

  it('shows controls only on the local turn and escapes names', () => {
    expect(hudMarkup(state())).toContain('A&lt;b&gt;');
    expect(hudMarkup(state({ mine: false }))).not.toContain('lh-weapons');
    expect(hudMarkup(state({ power: 0.5 }))).toContain('50%');
  });

  it('says when the shot is blocked, with a red crosshair', () => {
    const html = hudMarkup(state({ aiming: true, blocked: true }));
    expect(html).toContain('lh-cross blocked');
    expect(html).toContain('aim higher or move');
    expect(hudMarkup(state({ aiming: true }))).not.toContain('blocked');
  });
});
