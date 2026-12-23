/**
 * Flight: jumps, falls and knockback. A flying snail slides off steep surfaces and only comes to
 * rest on ground it can crawl; a jump steers a little and pulls itself over ledge lips.
 */
import { facingVector, setFacing } from '../entities/snail.js';
import { add, dot, scale, sub } from '../math/vec3.js';
import type { SimContext } from '../sim/types.js';
import type { Snail, SnailMotion, Vec3 } from '../state/types.js';
import { ledgeAhead } from './crawl.js';
import type { MovementConfig } from './movement-config.js';
import { dropToRest, pushOut } from './surface.js';

/** Longest distance covered between two collision checks, metres. */
const SUBSTEP = 0.2;
/** How fast a jump regains its forward speed after clearing an obstacle, m/s^2. */
const AIR_ACCEL = 14;
/** Height (m) a jump pulls itself up to get over a ledge lip. */
const LIP_HEIGHT = 0.9;
/** Seconds of going nowhere after which a wedged snail counts as landed. */
const WEDGE_TIME = 0.25;
/** Horizontal speed above which a knocked snail skids after touching down. */
const SKID_SPEED = 2.5;
/** Fastest a skid starts (m/s), so a hard hit slides about a metre beyond its landing, no more. */
const SKID_MAX = 5;

/** Takes off with `velocity`; `drive` keeps a jump's forward speed up against walls. */
export function startAirborne(snail: Snail, velocity: Vec3, drive = false): void {
  snail.grounded = false;
  snail.jumpsUsed = 1;
  snail.velocity = velocity;
  snail.airborneFromY = snail.position.y;
  const motion: SnailMotion = {};
  if (drive) motion.drive = { x: velocity.x, z: velocity.z, lastX: velocity.x, lastZ: velocity.z };
  snail.motion = motion;
}

/** Launch velocity of a jump along facing (scaled by the crawl direction; forward when 0). */
export function jumpVelocity(snail: Snail, cfg: MovementConfig): Vec3 {
  const dir = snail.moveIntent?.direction ?? 0;
  const f = scale(facingVector(snail), dir === 0 ? 1 : dir);
  return { x: f.x * cfg.jumpForwardSpeed, y: cfg.jumpUpSpeed, z: f.z * cfg.jumpForwardSpeed };
}

/** Mid-air steering and forward drive of a jump; dropped as soon as something else hits it. */
function steer(ctx: SimContext, snail: Snail, motion: SnailMotion, cfg: MovementConfig): Vec3 {
  const v = { ...snail.velocity };
  const drive = motion.drive;
  if (!drive) return v;
  if (Math.abs(v.x - drive.lastX) > 0.5 || Math.abs(v.z - drive.lastZ) > 0.5) {
    delete motion.drive;
    return v;
  }
  const turn = snail.moveIntent?.turn ?? 0;
  if (turn !== 0) {
    const a = turn * cfg.airTurnRate * ctx.dt;
    setFacing(snail, snail.facing + a);
    const c = Math.cos(a);
    const s = Math.sin(a);
    [drive.x, drive.z] = [drive.x * c + drive.z * s, drive.z * c - drive.x * s];
  }
  const dir = snail.moveIntent?.direction ?? 0;
  const against = dir !== 0 && dir * dot(facingVector(snail), { x: drive.x, y: 0, z: drive.z }) < 0;
  const share = against ? 0.4 : 1;
  const max = AIR_ACCEL * ctx.dt;
  v.x += Math.min(max, Math.max(-max, drive.x * share - v.x));
  v.z += Math.min(max, Math.max(-max, drive.z * share - v.z));
  return v;
}

/** Boosts a jump that clips a lip so that it carries over instead of bouncing off. */
function pullUp(ctx: SimContext, snail: Snail, v: Vec3, cfg: MovementConfig): Vec3 {
  const drive = snail.motion?.drive;
  // Once per jump: a second boost would let a snail hover against an overhang.
  if (snail.motion?.lipped) return v;
  const speed = drive ? Math.hypot(drive.x, drive.z) : 0;
  if (!drive || speed < 0.1) return v;
  const heading = { x: drive.x / speed, y: 0, z: drive.z / speed };
  const ledge = ledgeAhead(ctx, snail.position, heading, LIP_HEIGHT, cfg);
  if (!ledge) return v;
  if (snail.motion) snail.motion.lipped = true;
  const need = Math.sqrt(2 * cfg.gravity * (ledge.y - snail.position.y + 0.15));
  return { x: v.x, y: Math.max(v.y, need), z: v.z };
}

/** Comes to rest at the current position and reports the touchdown. */
function land(
  ctx: SimContext,
  snail: Snail,
  impact: Vec3,
  knocked: boolean,
  cfg: MovementConfig,
): void {
  const fromY = snail.airborneFromY ?? snail.position.y;
  const buffered = (snail.motion?.buffer ?? 0) > 0;
  const skid = knocked && Math.hypot(impact.x, impact.z) > SKID_SPEED;
  const share = skid ? Math.min(0.6, SKID_MAX / Math.hypot(impact.x, impact.z)) : 0;
  snail.velocity = { x: impact.x * share, y: 0, z: impact.z * share };
  snail.grounded = true;
  delete snail.airborneFromY;
  delete snail.jumpsUsed;
  delete snail.motion;
  if (snail.flipping) {
    delete snail.flipping;
    snail.recovery = cfg.backflipRecovery;
  }
  if (buffered && snail.moveIntent) snail.moveIntent.jumpRequested = true;
  const landing = {
    impactSpeed: Math.hypot(impact.x, impact.y, impact.z),
    fallDistance: Math.max(0, fromY - snail.position.y),
  };
  snail.pendingLanding = landing;
  ctx.emit({ type: 'snailLanded', snailId: snail.id, ...landing });
}

/** Moves one substep; returns the velocity left and whether the snail touched walkable ground. */
function substep(
  ctx: SimContext,
  snail: Snail,
  v: Vec3,
  h: number,
  cfg: MovementConfig,
): { v: Vec3; ground: boolean; hit: boolean } {
  const to = add(snail.position, scale(v, h));
  const r = cfg.radius;
  if (ctx.terrain.sampleLinear(to) >= r) {
    snail.position = to;
    return { v, ground: false, hit: false };
  }
  snail.position = pushOut(ctx.terrain, to, r);
  const n = ctx.terrain.normal(snail.position);
  const into = dot(v, n);
  if (into >= 0) return { v, ground: false, hit: false };
  // A surface brushed on the way up is something to slide along, not to stand on.
  const ground = n.y >= Math.cos(cfg.maxSlope) && v.y <= 0.5;
  return { v: sub(v, scale(n, into)), ground, hit: true };
}

/** Advances a flying snail by one tick. */
export function fly(ctx: SimContext, snail: Snail, cfg: MovementConfig): void {
  const motion = (snail.motion ??= {});
  delete motion.climbing;
  delete motion.speed;
  if (motion.coyote !== undefined) motion.coyote -= ctx.dt;
  if (motion.buffer !== undefined) motion.buffer -= ctx.dt;
  let v = steer(ctx, snail, motion, cfg);
  v.y -= cfg.gravity * ctx.dt;
  const from = snail.position;
  const count = Math.max(1, Math.ceil((Math.hypot(v.x, v.y, v.z) * ctx.dt) / SUBSTEP));
  for (let i = 0; i < count; i++) {
    const step = substep(ctx, snail, v, ctx.dt / count, cfg);
    if (step.ground) {
      const impact = v;
      snail.position = dropToRest(ctx.terrain, snail.position, cfg.radius, 1.5) ?? snail.position;
      land(ctx, snail, impact, !motion.drive && !snail.flipping, cfg);
      return;
    }
    v = step.hit && motion.drive ? pullUp(ctx, snail, step.v, cfg) : step.v;
  }
  snail.velocity = v;
  if (motion.drive) [motion.drive.lastX, motion.drive.lastZ] = [v.x, v.z];
  const gone = Math.hypot(
    snail.position.x - from.x,
    snail.position.y - from.y,
    snail.position.z - from.z,
  );
  motion.wedged = gone < 0.3 * ctx.dt ? (motion.wedged ?? 0) + ctx.dt : 0;
  if (motion.wedged > WEDGE_TIME) land(ctx, snail, v, false, cfg);
}
