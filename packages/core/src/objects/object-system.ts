import { runEffects } from '../content/effects/handlers.js';
import { withContent, type MatchContent } from '../content/match-content.js';
import { livingSnails } from '../entities/snail.js';
import { distance } from '../math/vec3.js';
import { GRAVITY } from '../physics/ballistics.js';
import { SNAIL_RADIUS } from '../physics/projectile-system.js';
import type { Simulation } from '../sim/simulation.js';
import type { SimContext } from '../sim/types.js';
import type { MapObject, Snail, Vec3 } from '../state/types.js';
import { skipTurnIfActiveDead } from '../turn/turn-hooks.js';
import { BARREL_EFFECTS, MINE_FUSE, OBJECT_RADIUS } from './object-rules.js';

/** Height of a mushroom's cap above its centre. */
const CAP_TOP = 0.45;
/** Horizontal reach of the cap. */
const CAP_RADIUS = 0.95;
/** Falls slower than this do not bounce (so snails can come to rest). */
const BOUNCE_MIN_SPEED = 3.5;
const BOUNCE_KEEP = 0.9;
const BOUNCE_MAX = 14;
const PUSH_OFF = 2.5;

function removeObject(
  ctx: SimContext,
  o: MapObject,
  reason: 'exploded' | 'water' | 'expired',
): void {
  ctx.state.objects = (ctx.state.objects ?? []).filter((x) => x.id !== o.id);
  ctx.emit({
    type: 'objectRemoved',
    objectId: o.id,
    kind: o.kind,
    position: { ...o.position },
    reason,
  });
}

/** Makes an object fall while the ground under it is gone; returns false once it is lost. */
function settle(ctx: SimContext, o: MapObject): boolean {
  const below: Vec3 = {
    x: o.position.x,
    y: o.position.y - OBJECT_RADIUS[o.kind] - 0.1,
    z: o.position.z,
  };
  if (ctx.terrain.isSolid(below)) {
    o.velocityY = 0;
    return true;
  }
  o.velocityY -= GRAVITY * ctx.dt;
  o.position = { ...o.position, y: o.position.y + o.velocityY * ctx.dt };
  if (o.position.y > ctx.state.terrain.waterLevel) return true;
  removeObject(ctx, o, 'water');
  return false;
}

/** Trips an armed mine if a snail is in reach (not during the turn intro). */
function proximity(ctx: SimContext, o: MapObject): void {
  if (
    o.kind !== 'mine' ||
    (o.armIn ?? 0) > 0 ||
    o.armSeconds !== undefined ||
    ctx.state.turn.phase === 'intro'
  )
    return;
  const reach = (o.triggerRadius ?? 1.5) + SNAIL_RADIUS;
  if (!livingSnails(ctx.state).some((s) => distance(s.position, o.position) <= reach)) return;
  o.fuse = MINE_FUSE;
  ctx.emit({ type: 'objectTriggered', objectId: o.id, kind: o.kind, position: { ...o.position } });
}

/** Bounces a snail that drops onto a mushroom cap. */
function bounce(ctx: SimContext, o: MapObject, s: Snail): void {
  if (s.grounded !== false || s.velocity.y > -BOUNCE_MIN_SPEED) return;
  const dx = s.position.x - o.position.x;
  const dz = s.position.z - o.position.z;
  const flat = Math.hypot(dx, dz);
  const gap = s.position.y - SNAIL_RADIUS - (o.position.y + CAP_TOP);
  if (flat > CAP_RADIUS || gap > 0.25 || gap < -0.6) return;
  const k = flat > 0.05 ? PUSH_OFF / flat : 0;
  s.velocity = {
    x: s.velocity.x + dx * k,
    y: Math.min(BOUNCE_MAX, -s.velocity.y * BOUNCE_KEEP),
    z: s.velocity.z + dz * k,
  };
  s.airborneFromY = s.position.y;
  ctx.emit({ type: 'mushroomBounced', objectId: o.id, position: { ...o.position } });
}

function detonate(ctx: SimContext, content: MatchContent, o: MapObject): void {
  removeObject(ctx, o, 'exploded');
  const effects = o.kind === 'barrel' ? BARREL_EFFECTS : (o.effects ?? []);
  runEffects(withContent(ctx, content), effects, o.position, {
    weaponId: o.weaponId,
    ownerSnailId: o.ownerSnailId,
  });
  skipTurnIfActiveDead(ctx);
}

/** Keeps stuck scheduled effects (Egg Timer) on their snail. */
function followStuck(ctx: SimContext): void {
  for (const s of ctx.state.scheduled) {
    if (s.stickSnailId === undefined) continue;
    const snail = livingSnails(ctx.state).find((x) => x.id === s.stickSnailId);
    if (snail) s.position = { ...snail.position };
  }
}

function step(ctx: SimContext, content: MatchContent): void {
  followStuck(ctx);
  for (const o of [...(ctx.state.objects ?? [])]) {
    if (!ctx.state.objects?.includes(o) || !settle(ctx, o)) continue;
    if (o.armSeconds !== undefined) {
      o.armSeconds -= ctx.dt;
      if (o.armSeconds <= 0) delete o.armSeconds;
    }
    if (o.kind === 'mushroom') {
      for (const s of livingSnails(ctx.state)) bounce(ctx, o, s);
    } else if (o.fuse === undefined) {
      proximity(ctx, o);
    } else {
      o.fuse -= ctx.dt;
      if (o.fuse <= 0) detonate(ctx, content, o);
    }
  }
}

/** Turn-start: mines arm, then age and crumble. */
function ageMines(ctx: SimContext): void {
  for (const o of [...(ctx.state.objects ?? [])]) {
    if ((o.armIn ?? 0) > 0) o.armIn = (o.armIn ?? 1) - 1;
    else if (o.turnsLeft !== undefined && o.fuse === undefined) {
      o.turnsLeft -= 1;
      if (o.turnsLeft <= 0) removeObject(ctx, o, 'expired');
    }
  }
}

/** Registers the object system (barrels, mushrooms, mines) and its turn-start hook. */
export function registerObjects(sim: Simulation, content: MatchContent): void {
  sim.addSystem('objects', (ctx) => step(ctx, content));
  sim.registerTurnStartHook('mines', ageMines);
}
