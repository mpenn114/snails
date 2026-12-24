/**
 * Grounded movement: collide-and-slide along the surface, ledge pull-ups, climbing out of holes
 * and the guard that keeps a crawling snail from wandering off a deadly drop.
 */
import { add, dot, scale, sub } from '../math/vec3.js';
import type { SimContext } from '../sim/types.js';
import type { Snail, SnailMotion, Vec3 } from '../state/types.js';
import type { MovementConfig } from './movement-config.js';
import { crawlBlockedBySnail } from './snail-collision.js';
import { UP, dropToRest, isDeadlyDrop, isFree, isHemmedIn, pushOut } from './surface.js';

/** Outcome of one crawl step. */
export type CrawlResult = 'moved' | 'blocked' | 'fell';

/** Seconds of fruitless pushing before a hemmed-in snail starts up the wall. */
const SCRAMBLE_AFTER = 0.35;
/** How far ahead (m) a ledge is looked for. */
const LEDGE_REACH = 0.3;
/** Surface-normal height at which crawling is at full speed. */
const FULL_SPEED_NY = 0.85;
/** Speed share left on the steepest surface. */
const STEEP_SPEED = 0.4;
/** Surface-normal heights that count as near sheer, and as ground to stand on. */
const PERCH_NY = 0.5;
const WALKABLE_NY = 0.7;
/** How far below (m) that ground is looked for. */
const PERCH_HEIGHT = 1.5;
/** Speed (m/s) away from the face. */
const PERCH_PUSH = 1.8;
/** A step dropping further than this (m) is a fall, not a snap to the ground below. */
const FALL_STEP = 0.2;

function unit(v: Vec3): Vec3 | null {
  const len = Math.hypot(v.x, v.y, v.z);
  return len < 1e-6 ? null : scale(v, 1 / len);
}

/** Share of full speed on a surface with normal `n`. */
function slopeFactor(n: Vec3, cfg: MovementConfig): number {
  const low = Math.cos(cfg.maxSlope);
  const t = Math.min(1, Math.max(0, (n.y - low) / Math.max(0.01, FULL_SPEED_NY - low)));
  return STEEP_SPEED + (1 - STEEP_SPEED) * t;
}

/** Heading with its into-the-wall part removed: how a snail slides along something steep. */
function alongWall(heading: Vec3, n: Vec3): Vec3 {
  const flat = unit({ x: n.x, y: 0, z: n.z });
  if (!flat) return heading;
  const into = dot(heading, flat);
  return into < 0 ? sub(heading, scale(flat, into)) : heading;
}

/**
 * The spot `ds` metres on from `p` in the direction of `heading`, following the surface, or null
 * when the terrain there cannot be crawled.
 */
function surfaceStep(
  ctx: SimContext,
  p: Vec3,
  heading: Vec3,
  ds: number,
  cfg: MovementConfig,
): Vec3 | null {
  const r = cfg.radius;
  const n = ctx.terrain.normal(p);
  const tangent = unit(sub(heading, scale(n, dot(heading, n))));
  if (!tangent) return null;
  const moved = pushOut(ctx.terrain, add(p, scale(tangent, ds * slopeFactor(n, cfg))), r);
  const rest = dropToRest(ctx.terrain, moved, r, cfg.stepHeight) ?? moved;
  if (!isFree(ctx.terrain, rest, r)) return null;
  const nn = ctx.terrain.normal(rest);
  if (nn.y < Math.cos(cfg.maxSlope) && rest.y > p.y + 1e-4) return null;
  const forward = (rest.x - p.x) * heading.x + (rest.z - p.z) * heading.z;
  return forward > ds * 0.05 || (rest.y - p.y > ds * 0.15 && forward > -ds * 0.05) ? rest : null;
}

/** A walkable spot just ahead and at most `height` higher, or null. */
export function ledgeAhead(
  ctx: SimContext,
  p: Vec3,
  heading: Vec3,
  height: number,
  cfg: MovementConfig,
): Vec3 | null {
  // Look lower too, for lips under a low ceiling.
  return ledgeAt(ctx, p, heading, height, cfg) ?? ledgeAt(ctx, p, heading, height * 0.4, cfg);
}

function ledgeAt(
  ctx: SimContext,
  p: Vec3,
  heading: Vec3,
  height: number,
  cfg: MovementConfig,
): Vec3 | null {
  const r = cfg.radius;
  const top = {
    x: p.x + heading.x * LEDGE_REACH,
    y: p.y + height + 0.1,
    z: p.z + heading.z * LEDGE_REACH,
  };
  if (!isFree(ctx.terrain, top, r) || !isFree(ctx.terrain, { x: p.x, y: top.y, z: p.z }, r)) {
    return null;
  }
  const rest = dropToRest(ctx.terrain, top, r, height + 0.1);
  if (!rest || rest.y <= p.y + 0.02) return null;
  return ctx.terrain.normal(rest).y >= Math.cos(cfg.maxSlope) ? rest : null;
}

/**
 * True while there is still a wall to climb. It ends with the wall (at its top, or where it
 * leans away), so a climbing snail never carries on up into the air.
 */
function besideWall(ctx: SimContext, p: Vec3, heading: Vec3, cfg: MovementConfig): boolean {
  const reach = cfg.radius + 0.12;
  return (
    ctx.terrain.sampleLinear(p) <= reach + 0.08 &&
    ctx.terrain.sampleLinear(add(p, scale(heading, LEDGE_REACH))) <= reach
  );
}

/** Rises towards a ledge, or up the wall of a hole; false when there is no way up here. */
function climb(
  ctx: SimContext,
  snail: Snail,
  motion: SnailMotion,
  heading: Vec3,
  cfg: MovementConfig,
): boolean {
  const p = snail.position;
  const ledge = ledgeAhead(ctx, p, heading, cfg.stepHeight, cfg);
  if (!ledge) {
    const scrambling =
      motion.climbing === true ||
      ((motion.push ?? 0) > SCRAMBLE_AFTER && (cfg.wallClimb || isHemmedIn(ctx.terrain, p)));
    if (!scrambling) return false;
  }
  const rise = Math.min(cfg.climbSpeed * ctx.dt, ledge ? ledge.y - p.y + 0.03 : Infinity);
  let up = add(p, scale(UP, rise));
  // Hug the wall: lean in only while off it, so the climb never chatters against it.
  const gap = ctx.terrain.sampleLinear(up) - cfg.radius;
  if (gap > 0.08) up = add(up, scale(heading, Math.min(gap, rise)));
  else if (gap < -0.02) up = pushOut(ctx.terrain, up, cfg.radius);
  if (up.y <= p.y + rise * 0.2 || !isFree(ctx.terrain, up, cfg.radius)) return false;
  snail.position = up;
  motion.climbing = true;
  return true;
}

/** True while the drop ahead should still hold the snail back. */
function heldAtEdge(
  ctx: SimContext,
  snail: Snail,
  motion: SnailMotion,
  heading: Vec3,
  cfg: MovementConfig,
): boolean {
  const water = ctx.state.terrain.waterLevel;
  const at = add(snail.position, scale(heading, cfg.radius + 0.05));
  if (!isDeadlyDrop(ctx.terrain, at, cfg.radius, cfg.edgeDrop, water)) {
    delete motion.edge;
    return false;
  }
  motion.edge = (motion.edge ?? 0) + ctx.dt;
  return motion.edge < cfg.edgeHold;
}

/** Share of full speed to use near an edge: slower when a deadly drop is a little way ahead. */
export function edgeCaution(ctx: SimContext, p: Vec3, heading: Vec3, cfg: MovementConfig): number {
  const at = add(p, scale(heading, cfg.radius + 0.7));
  const water = ctx.state.terrain.waterLevel;
  return isDeadlyDrop(ctx.terrain, at, cfg.radius, cfg.edgeDrop, water) ? 0.55 : 1;
}

/** Where a step along `heading` ends up, sliding round whatever solid thing is in the way. */
function stepOrSlide(
  ctx: SimContext,
  snail: Snail,
  heading: Vec3,
  ds: number,
  cfg: MovementConfig,
): Vec3 | null {
  const p = snail.position;
  const clear = (q: Vec3 | null): Vec3 | null =>
    q && !crawlBlockedBySnail(ctx.state, snail, q, cfg.radius) ? q : null;
  const straight = surfaceStep(ctx, p, heading, ds, cfg);
  if (straight) {
    if (clear(straight)) return straight;
    // A snail or barrel in the way: go round its side.
    for (const turn of [0.9, -0.9, 1.4, -1.4]) {
      const c = Math.cos(turn);
      const s = Math.sin(turn);
      const side = { x: heading.x * c + heading.z * s, y: 0, z: heading.z * c - heading.x * s };
      const q = clear(surfaceStep(ctx, p, side, ds * c, cfg));
      if (q) return q;
    }
    return null;
  }
  const n = ctx.terrain.normal(add(p, scale(heading, cfg.radius * 0.4)));
  const slide = alongWall(heading, n);
  const speed = Math.hypot(slide.x, slide.z);
  if (speed < 0.3) return null;
  return clear(surfaceStep(ctx, p, scale(slide, 1 / speed), ds * speed, cfg));
}

/**
 * For a snail left clinging to the foot of a near-sheer face with walkable ground just below:
 * the rounded corner there would otherwise hold it up in the air. Returns the velocity that drops it
 * clear of the face, or null.
 */
export function perchedAtFoot(ctx: SimContext, p: Vec3, cfg: MovementConfig): Vec3 | null {
  const n = ctx.terrain.normal(p);
  const flat = unit({ x: n.x, y: 0, z: n.z });
  if (!flat || n.y >= PERCH_NY) return null;
  const rest = dropToRest(ctx.terrain, add(p, scale(flat, 0.3)), cfg.radius, PERCH_HEIGHT);
  const clear = rest && p.y - rest.y > FALL_STEP && ctx.terrain.normal(rest).y > WALKABLE_NY;
  return clear ? scale(flat, PERCH_PUSH) : null;
}

/** Puts a resting snail back on the ground, or reports that there is none under it. */
export function settle(ctx: SimContext, snail: Snail, cfg: MovementConfig): boolean {
  const p = snail.position;
  const r = cfg.radius;
  // Common case: still supported, one sample.
  if (ctx.terrain.sampleLinear({ x: p.x, y: p.y - 0.06, z: p.z }) <= r) {
    if (ctx.terrain.sampleLinear(p) < r - 0.2) snail.position = pushOut(ctx.terrain, p, r);
    return true;
  }
  const rest = dropToRest(ctx.terrain, p, r, cfg.stepHeight);
  if (!rest) return false;
  snail.position = rest;
  return ctx.terrain.normal(rest).y >= Math.cos(cfg.maxSlope);
}

/**
 * Crawls `ds` metres along `heading` (a horizontal unit vector). `guard` applies the edge guard.
 */
export function crawl(
  ctx: SimContext,
  snail: Snail,
  motion: SnailMotion,
  heading: Vec3,
  ds: number,
  cfg: MovementConfig,
  guard: boolean,
): CrawlResult {
  if (guard && heldAtEdge(ctx, snail, motion, heading, cfg)) return 'blocked';
  const from = snail.position;
  if (motion.climbing && !besideWall(ctx, from, heading, cfg)) delete motion.climbing;
  // While pulling up, leave the wall only once a ledge is level with us.
  const next = motion.climbing
    ? ledgeAhead(ctx, from, heading, 0.15, cfg)
    : stepOrSlide(ctx, snail, heading, ds, cfg);
  if (next && !motion.climbing && from.y - next.y > FALL_STEP) {
    const out = { x: next.x, y: from.y, z: next.z };
    if (isFree(ctx.terrain, out, cfg.radius)) {
      snail.position = out;
      return 'fell';
    }
  }
  if (next && !motion.climbing) {
    // A step back to where the last one began is a ping-pong on a crease: stand still instead.
    const back = motion.from;
    const undo = back && Math.hypot(next.x - back.x, next.y - back.y, next.z - back.z) < ds * 0.9;
    motion.from = from;
    if (undo) {
      motion.push = (motion.push ?? 0) + ctx.dt;
      return settle(ctx, snail, cfg) ? 'moved' : 'fell';
    }
    snail.position = next;
    const gained = Math.hypot(next.x - from.x, next.z - from.z) + Math.abs(next.y - from.y);
    motion.push = gained > ds * 0.35 ? 0 : (motion.push ?? 0) + ctx.dt;
  } else {
    if (climb(ctx, snail, motion, heading, cfg)) return 'moved';
    delete motion.climbing;
    const over = surfaceStep(ctx, from, heading, ds, cfg);
    if (over && !crawlBlockedBySnail(ctx.state, snail, over, cfg.radius)) snail.position = over;
    else {
      motion.push = (motion.push ?? 0) + ctx.dt;
      return settle(ctx, snail, cfg) ? 'blocked' : 'fell';
    }
  }
  return settle(ctx, snail, cfg) ? 'moved' : 'fell';
}
