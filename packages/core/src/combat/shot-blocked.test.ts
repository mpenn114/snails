import { describe, expect, it } from 'vitest';
import { SdfGrid } from '../terrain/sdf-grid.js';
import { LAUNCH_HEIGHT, shotBlocked, sightOrigin, type SightedWeapon } from './shot-blocked.js';

const launch = { minSpeed: 3, maxSpeed: 20, gravityScale: 1, windScale: 0, projectileRadius: 0.2 };
const weapon: SightedWeapon = { launch };
const wind = { strength: 0, direction: 0 };
const position = { x: 5, y: 3, z: 5 };
const aim = { angle: 0.2, power: 0.8 };

/** A flat floor at y = 2.5 with an optional wall slab starting at x = `wallX`. */
function world(wallX?: number): SdfGrid {
  const grid = new SdfGrid(41, 25, 21, 0.5);
  for (let z = 0; z <= 20; z++)
    for (let y = 0; y <= 24; y++)
      for (let x = 0; x <= 40; x++) {
        const floor = y * 0.5 - 2.5;
        const wall = wallX === undefined ? 4 : wallX - x * 0.5;
        grid.set(x, y, z, Math.min(floor, wall));
      }
  return grid;
}

const blocked = (grid: SdfGrid, w = weapon, a = aim): boolean =>
  shotBlocked(grid, position, 0, a, w, wind);

describe('shotBlocked', () => {
  it('leaves from the eyes unless made for close work', () => {
    expect(sightOrigin(position, weapon).y).toBeCloseTo(position.y + LAUNCH_HEIGHT);
    expect(sightOrigin(position, { launch: { ...launch, fromBody: true } })).toBe(position);
  });

  it('refuses a wall right in front but not one far off', () => {
    expect(blocked(world(6.2))).toBe(true);
    expect(blocked(world(12))).toBe(false);
    expect(blocked(world())).toBe(false);
  });

  it('refuses a weak shot into the ground at the feet', () => {
    expect(blocked(world(), weapon, { angle: -1, power: 0.5 })).toBe(true);
  });

  it('lets the eyes see over a low ledge the body could not shoot over', () => {
    expect(blocked(world(), weapon, { angle: 0, power: 1 })).toBe(false);
  });

  it('exempts melee and body-launched weapons', () => {
    expect(blocked(world(6.2), { launch: { ...launch, fromBody: true } })).toBe(false);
    expect(blocked(world(6.2), { launch, melee: { reach: 1 } })).toBe(false);
  });
});
