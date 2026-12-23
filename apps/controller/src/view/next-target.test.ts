import { describe, expect, it } from 'vitest';
import { nextTarget, yawToward } from './next-target';

const snail = (id: string, x: number, alive = true) => ({ id, position: { x, y: 0, z: 0 }, alive });
const teams = [
  { id: 'a', snails: [snail('me', 0), snail('pal', 1)] },
  { id: 'b', snails: [snail('far', 30), snail('near', 5), snail('dead', 2, false)] },
];

describe('next target', () => {
  it('steps through living enemies from the nearest and wraps', () => {
    expect(nextTarget(teams, 'me', null)?.id).toBe('near');
    expect(nextTarget(teams, 'me', 'near')?.id).toBe('far');
    expect(nextTarget(teams, 'me', 'far')?.id).toBe('near');
  });

  it('turns with the snail convention: -Z is a quarter turn', () => {
    expect(yawToward({ x: 0, z: 0 }, { x: 0, z: -5 })).toBeCloseTo(Math.PI / 2);
  });
});
