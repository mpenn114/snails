import { Rng } from '../rng.js';
import type { GameState, MapObjectKind, Vec3 } from '../state/types.js';
import { findGround } from '../terrain/collision.js';
import type { SdfGrid } from '../terrain/sdf-grid.js';
import { addObject, OBJECT_RADIUS } from './object-rules.js';

/** Salt for the hazard RNG, so placement never shifts the other random streams. */
const HAZARD_SALT = 0x6a09e667;
/** Minimum distance from a hazard to any snail spawn and to another hazard. */
const SNAIL_CLEAR = 5;
const HAZARD_CLEAR = 4;
const ATTEMPTS = 400;
const MARGIN = 4;

/** Fixed hazard spots of the Weapons demo arena as `[x fraction, z fraction, kind]`. */
const DEMO_SPOTS: readonly (readonly [number, number, MapObjectKind])[] = [
  [0.2, 0.35, 'barrel'],
  [0.2, 0.65, 'mushroom'],
  [0.4, 0.4, 'barrel'],
  [0.4, 0.46, 'barrel'],
  [0.55, 0.6, 'mushroom'],
  [0.68, 0.4, 'barrel'],
];

/** Puts an object resting on the ground at `(x, z)`, or returns false if there is none. */
function place(
  state: GameState,
  grid: SdfGrid,
  kind: MapObjectKind,
  x: number,
  z: number,
): boolean {
  const top = grid.worldSize().y;
  const hit = findGround(grid, { x, y: top, z }, top);
  if (!hit || hit.point.y < state.terrain.waterLevel + 1) return false;
  if (grid.normal(hit.point).y < 0.75) return false;
  const position: Vec3 = { x, y: hit.point.y + OBJECT_RADIUS[kind], z };
  if (grid.isSolid({ x, y: position.y + 1, z })) return false;
  addObject(state, { kind, position, velocityY: 0, ownerSnailId: '', weaponId: `hazard:${kind}` });
  return true;
}

function tooClose(state: GameState, x: number, z: number): boolean {
  const near = (p: Vec3, d: number): boolean => Math.hypot(p.x - x, p.z - z) < d;
  return (
    state.teams.some((t) => t.snails.some((s) => near(s.position, SNAIL_CLEAR))) ||
    (state.objects ?? []).some((o) => near(o.position, HAZARD_CLEAR))
  );
}

/**
 * Seeds the map's hazards at match start: 3 to 8 barrels and mushrooms by map width, kept away
 * from spawns. Deterministic from the match seed; the demo arena uses fixed spots.
 */
export function placeHazards(state: GameState, grid: SdfGrid, demo: boolean): void {
  const size = grid.worldSize();
  if (demo) {
    for (const [u, v, kind] of DEMO_SPOTS) place(state, grid, kind, u * size.x, v * size.z);
    return;
  }
  const rng = new Rng((state.seed ^ HAZARD_SALT) >>> 0);
  const wanted = Math.min(8, Math.max(3, Math.round(size.x / 10)));
  let made = 0;
  for (let i = 0; i < ATTEMPTS && made < wanted; i++) {
    const x = MARGIN + rng.next() * Math.max(1, size.x - 2 * MARGIN);
    const z = MARGIN + rng.next() * Math.max(1, size.z - 2 * MARGIN);
    const kind: MapObjectKind = made % 3 === 2 ? 'mushroom' : 'barrel';
    if (!tooClose(state, x, z) && place(state, grid, kind, x, z)) made++;
  }
}
