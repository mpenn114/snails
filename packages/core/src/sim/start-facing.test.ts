import { describe, expect, it } from 'vitest';
import { createMatch } from './match.js';
import { START_VIEW_METRES, openFacing, viewDistance } from './start-facing.js';

const wallAt = (x: number) => ({
  cellSize: 0.5,
  sampleLinear: (p: { x: number }) => x - p.x,
  normal: () => ({ x: -1, y: 0, z: 0 }),
});

describe('start facing', () => {
  it('keeps the wanted direction when the view is open', () => {
    expect(openFacing(wallAt(100), { x: 0, y: 0, z: 0 }, 0.3)).toBeCloseTo(0.3);
  });

  it('turns away from a wall as little as needed', () => {
    const at = { x: 0, y: 0, z: 0 };
    const yaw = openFacing(wallAt(2), at, 0);
    expect(viewDistance(wallAt(2), at, yaw)).toBe(START_VIEW_METRES);
    expect(Math.abs(yaw)).toBeLessThan(Math.PI / 2 + 0.01);
  });

  it.each(['island', 'highlands', 'canyon', 'caverns', 'archipelago'] as const)(
    'nobody starts nose to wall on %s',
    (mapStyle) => {
      for (const seed of [1, 2, 3]) {
        const teams = ['a', 'b', 'c'].map((id) => ({ id, name: id, colour: '#fff' }));
        const { sim } = createMatch({ seed, teams, weapons: [], settings: { mapStyle } });
        for (const s of sim.state.teams.flatMap((t) => t.snails))
          expect(viewDistance(sim.terrain, s.position, s.facing)).toBeGreaterThan(4);
      }
    },
    30_000,
  );
});
