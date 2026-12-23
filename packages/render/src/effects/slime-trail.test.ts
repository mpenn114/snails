import { describe, expect, it } from 'vitest';
import type { RenderState } from '../render-loop.js';
import { SlimeTrail } from './slime-trail.js';

const state = (x: number): RenderState =>
  ({
    snapshot: {
      turn: { activeSnailId: null },
      teams: [
        {
          id: 't',
          colour: '#ff0000',
          snails: [
            { id: 's', name: 's', position: { x, y: 1, z: 0 }, facing: 0, health: 1, alive: true },
          ],
        },
      ],
    },
  }) as unknown as RenderState;

describe('SlimeTrail', () => {
  it('lays patches only as a snail moves, and ignores teleports', () => {
    const trail = new SlimeTrail(() => 0.5);
    trail.update(0.1, state(0));
    trail.update(0.1, state(0.1));
    expect(trail.count).toBe(0);
    trail.update(0.1, state(0.5));
    expect(trail.count).toBe(1);
    trail.update(0.1, state(20));
    expect(trail.count).toBe(1);
    trail.dispose();
  });
});
