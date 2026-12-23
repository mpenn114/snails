import { livingSnails, findSnail } from '../../entities/snail.js';
import { distance, sub } from '../../math/vec3.js';
import { addObject, OBJECT_RADIUS } from '../../objects/object-rules.js';
import { GRAVITY } from '../../physics/ballistics.js';
import type { Snail, Vec3 } from '../../state/types.js';
import { findGround } from '../../terrain/collision.js';
import { fillSolid, type FillShape } from '../../terrain/fill.js';
import type { EffectContext } from '../match-content.js';
import type { EffectOf } from './effect-schemas.js';
import type { EffectSource } from './handlers.js';

/** Clearance kept around living snails and crates when a wall grows. */
const KEEP_OUT = 1.1;
/** Air time (s) of a pulled snail: one hop that comes down at the point it is pulled to. */
const PULL_AIR_TIME = 0.7;

/** Handler of the `fill` effect: grows a wall across the line from the firer. */
export function fillHandler(
  ctx: EffectContext,
  e: EffectOf<'fill'>,
  at: Vec3,
  source: EffectSource,
): void {
  const owner = findSnail(ctx.state, source.ownerSnailId);
  const dir = owner ? { x: at.x - owner.position.x, z: at.z - owner.position.z } : { x: 1, z: 0 };
  const len = Math.hypot(dir.x, dir.z) || 1;
  const shape: FillShape = {
    centre: { ...at },
    axis: { x: -dir.z / len, z: dir.x / len },
    width: e.width,
    height: e.height,
    thickness: e.thickness,
    keepOut: [
      ...livingSnails(ctx.state).map((s) => ({ ...s.position })),
      ...ctx.state.crates.map((c) => ({ ...c.position })),
    ],
    keepOutRadius: KEEP_OUT,
  };
  const chunks = fillSolid(ctx.terrain, shape);
  ctx.emit({ type: 'terrainFilled', ...shape, chunks });
}

/** Handler of the `pull` effect: yanks nearby snails towards the point. */
export function pullHandler(ctx: EffectContext, e: EffectOf<'pull'>, at: Vec3): void {
  ctx.emit({ type: 'snailsPulled', position: { ...at }, radius: e.radius });
  for (const snail of livingSnails(ctx.state)) {
    const d = distance(snail.position, at);
    if (d > e.radius || d < 0.3) continue;
    const to = sub(at, snail.position);
    const flat = Math.min(1 / PULL_AIR_TIME, e.strength / (Math.hypot(to.x, to.z) || 1));
    const rise = Math.max(0, to.y / PULL_AIR_TIME);
    snail.velocity = { x: to.x * flat, y: rise + (GRAVITY * PULL_AIR_TIME) / 2, z: to.z * flat };
    if (snail.grounded !== false) {
      snail.grounded = false;
      snail.airborneFromY = snail.position.y;
    }
  }
}

/** Puts `snail` at `to`, airborne so it settles. */
function relocate(ctx: EffectContext, snail: Snail, to: Vec3): void {
  const from = { ...snail.position };
  snail.position = { ...to };
  snail.velocity = { x: 0, y: 0, z: 0 };
  snail.grounded = false;
  snail.airborneFromY = to.y;
  ctx.emit({ type: 'snailMoved', snailId: snail.id, from, to: { ...to } });
}

/** `move` mode `swap`: the firer and the snail nearest the point exchange places. */
export function swapHandler(
  ctx: EffectContext,
  e: EffectOf<'move'>,
  at: Vec3,
  source: EffectSource,
): void {
  const me = findSnail(ctx.state, source.ownerSnailId);
  if (!me || !me.alive) return;
  const reach = e.radius ?? 2;
  const other = livingSnails(ctx.state)
    .filter((s) => s.id !== me.id && distance(s.position, at) <= reach)
    .sort((a, b) => distance(a.position, at) - distance(b.position, at))[0];
  if (!other) return;
  const mine = { ...me.position };
  relocate(ctx, me, other.position);
  relocate(ctx, other, mine);
}

/** Handler of the `mine` effect: drops an unarmed proximity mine on the ground. */
export function mineHandler(
  ctx: EffectContext,
  e: EffectOf<'mine'>,
  at: Vec3,
  source: EffectSource,
): void {
  const hit = findGround(ctx.terrain, { x: at.x, y: at.y + 0.6, z: at.z }, 40);
  const y = (hit ? hit.point.y : at.y) + OBJECT_RADIUS.mine;
  const obj = addObject(ctx.state, {
    kind: 'mine',
    position: { x: at.x, y, z: at.z },
    velocityY: 0,
    ownerSnailId: source.ownerSnailId,
    weaponId: source.weaponId,
    armIn: e.armTurns,
    ...(e.armSeconds !== undefined ? { armSeconds: e.armSeconds } : {}),
    turnsLeft: e.turns,
    triggerRadius: e.triggerRadius,
    effects: e.effects.map((x) => ({ ...x })),
  });
  ctx.emit({ type: 'objectAdded', objectId: obj.id, kind: 'mine', position: { ...obj.position } });
}
