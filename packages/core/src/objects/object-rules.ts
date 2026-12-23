import type { BasicEffect } from '../content/effects/effect-schemas.js';
import type { GameState, MapObject, MapObjectKind, Vec3 } from '../state/types.js';

/** Collision sphere radius of each object kind. */
export const OBJECT_RADIUS: Readonly<Record<MapObjectKind, number>> = {
  barrel: 0.5,
  mushroom: 0.75,
  mine: 0.3,
};

/** Seconds from a blast touching a barrel to it going off (so chains ripple). */
export const CHAIN_FUSE = 0.25;
/** Seconds a mine beeps after a snail trips it, leaving time to scuttle away. */
export const MINE_FUSE = 1.5;

/** What an exploding pufferball barrel does: 25 damage within 3 m and a small crater. */
export const BARREL_EFFECTS: readonly BasicEffect[] = [
  { type: 'carve', radius: 1.8, power: 14 },
  { type: 'damage', radius: 3, maxDamage: 25, knockback: 9, falloff: 'linear' },
];

/** The objects list, created on first use. */
export function objectsOf(state: GameState): MapObject[] {
  return (state.objects ??= []);
}

/** Adds an object with the next deterministic id. */
export function addObject(state: GameState, init: Omit<MapObject, 'id'>): MapObject {
  const n = state.nextObjectId ?? 1;
  const obj: MapObject = { id: `o${n}`, ...init, position: { ...init.position } };
  state.nextObjectId = n + 1;
  objectsOf(state).push(obj);
  return obj;
}

/** True while any object is counting down or falling (the turn waits for it). */
export function objectsBusy(state: GameState): boolean {
  return (state.objects ?? []).some(
    (o) => o.fuse !== undefined || o.velocityY !== 0 || o.armSeconds !== undefined,
  );
}

/**
 * Lights the fuse of every barrel and mine whose body lies within `radius` of a blast. Mushrooms
 * are unaffected. Returns the objects newly lit.
 */
export function igniteObjects(
  state: GameState,
  centre: Vec3,
  radius: number,
  ownerSnailId: string,
): MapObject[] {
  const lit: MapObject[] = [];
  for (const o of state.objects ?? []) {
    if (o.kind === 'mushroom' || o.fuse !== undefined) continue;
    const d = Math.hypot(o.position.x - centre.x, o.position.y - centre.y, o.position.z - centre.z);
    if (d - OBJECT_RADIUS[o.kind] > radius) continue;
    o.fuse = CHAIN_FUSE;
    if (ownerSnailId !== '') o.ownerSnailId = ownerSnailId;
    lit.push(o);
  }
  return lit;
}
