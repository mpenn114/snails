import { describe, expect, it } from 'vitest';
import { crowdingSnails } from './walk-ghosts';

const eye = { x: 0, y: 6, z: 0 };
const active = { x: 7, y: 0, z: 0 };
const on = (k: number, z = 0) => ({ x: 7 * k, y: 6 - 5.4 * k - 0.6, z });

describe('snails crowding the movement camera', () => {
  it('ghosts one near the lens and across the view', () => {
    expect(crowdingSnails(eye, active, [{ id: 'near', ...on(0.3) }])).toEqual(['near']);
  });

  it('leaves alone those beside the snail or well to the side', () => {
    const others = [
      { id: 'beside', ...on(0.95, 1) },
      { id: 'wide', ...on(0.4, 6) },
      { id: 'behind', x: -3, y: 6, z: 0 },
    ];
    expect(crowdingSnails(eye, active, others)).toEqual([]);
  });
});
