import { describe, expect, it } from 'vitest';
import { ShotMemory } from './shot-memory';

const at = (x: number) => ({ x, y: 1, z: 0 });

describe('shot memory', () => {
  it('keeps the flown path and landing of the first shot of a turn', () => {
    const m = new ShotMemory();
    const team = () => 'A';
    m.turnStart();
    m.events(
      [{ type: 'projectileFired', projectileId: 'p1', snailId: 'A:0', position: at(0) }],
      team,
    );
    m.sample([{ id: 'p1', position: at(3) }]);
    m.events(
      [{ type: 'projectileFired', projectileId: 'child', snailId: 'A:0', position: at(9) }],
      team,
    );
    m.events([{ type: 'projectileHit', projectileId: 'p1', position: at(6) }], team);
    expect(m.last('A')?.points.map((p) => p.x)).toEqual([0, 3, 6]);
    expect(m.last('A')?.landed?.x).toBe(6);
    expect(m.last('B')).toBeNull();
  });
});
