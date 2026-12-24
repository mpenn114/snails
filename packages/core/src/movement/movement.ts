import { teamStat } from '../research/tech-effects.js';
import { facingVector, findSnail, livingSnails, setFacing } from '../entities/snail.js';
import { add, scale } from '../math/vec3.js';
import type { CommandHandler, SimContext, SystemFn } from '../sim/types.js';
import type { Snail, SnailMotion, Vec3 } from '../state/types.js';
import type { ContentRegistry } from '../content/registry.js';
import type { StatusDefinition } from '../content/types.js';
import { statusJumpMultiplier, statusMoveSpeedMultiplier } from '../status/status-system.js';
import { fly, jumpVelocity, startAirborne } from './airborne.js';
import { clearIntent, isControllable } from './control.js';
import { crawl, edgeCaution, perchedAtFoot, settle, type CrawlResult } from './crawl.js';
import { DEFAULT_MOVEMENT_CONFIG, type MovementConfig } from './movement-config.js';
import { dropToRest, isFree, pushOut } from './surface.js';

/** Speed (m/s) below which a skidding snail has stopped. */
const SKID_STOP = 0.15;
const STILL = { x: 0, y: 0, z: 0 };
/** Seconds of pushing at something impassable before the refusal is announced. */
const BLOCKED_NOTICE = 0.25;
/** Steepest angle the support model can cling to, radians. */
const CLING_LIMIT = (85 * Math.PI) / 180;

function clampInput(v: number | undefined, lo: number, fallback: number): number {
  return Number.isFinite(v) ? Math.min(1, Math.max(lo, v as number)) : fallback;
}

/**
 * Stores the move/jump intent on the snail. Two axes: `direction` is relative to facing
 * (+1 crawls forward, -1 backward, 0 stops) and `turn` (-1..1, default 0) steers the facing.
 * `magnitude` (0..1, default 1) scales the crawl speed for analogue sticks. A jump request is
 * sticky until the movement system consumes it. Unknown, dead or inactive snails are ignored.
 */
export const moveCommandHandler: CommandHandler<'move'> = (ctx, cmd) => {
  const snail = findSnail(ctx.state, cmd.snailId);
  if (!snail || !snail.alive || !isControllable(ctx.state, snail)) return;
  const pending = snail.moveIntent?.jumpRequested ?? false;
  const magnitude = clampInput(cmd.magnitude, 0, 1);
  snail.moveIntent = {
    direction: cmd.direction,
    turn: clampInput(cmd.turn, -1, 0),
    jumpRequested: pending || cmd.jump === true,
    ...(magnitude < 1 ? { magnitude } : {}),
    ...(cmd.backflip === true || snail.moveIntent?.backflipRequested === true
      ? { backflipRequested: true }
      : {}),
  };
};

/**
 * Creates the movement system: crawling on terrain, climbing, jumping, falling.
 * Emits `{ type: 'snailLanded', snailId, impactSpeed, fallDistance }` on touchdown.
 * With `statuses`, crawl and jump speeds are scaled by the snail's status multipliers.
 * A jump goes along facing (scaled by direction; straight forward when direction is 0).
 * The input of a snail that is not being controlled is discarded.
 */
export function movementSystem(
  config: MovementConfig = DEFAULT_MOVEMENT_CONFIG,
  statuses?: ContentRegistry<StatusDefinition>,
): SystemFn {
  return (ctx) => {
    for (const snail of livingSnails(ctx.state)) {
      if (!isControllable(ctx.state, snail)) clearIntent(snail);
      if (snail.grounded === false) {
        tryAirJump(ctx, snail, config);
        fly(ctx, snail, config);
      } else {
        const slow = statuses ? statusMoveSpeedMultiplier(snail, statuses) : 1;
        const jump = statuses ? statusJumpMultiplier(snail, statuses) : 1;
        stepGrounded(ctx, snail, hindered(techMovementConfig(ctx, snail, config), slow, jump));
      }
    }
  };
}

/** Movement parameters after status multipliers on crawl and jump speed. */
function hindered(cfg: MovementConfig, slow: number, jump: number): MovementConfig {
  if (slow === 1 && jump === 1) return cfg;
  return {
    ...cfg,
    crawlSpeed: cfg.crawlSpeed * slow,
    jumpUpSpeed: cfg.jumpUpSpeed * jump,
    jumpForwardSpeed: cfg.jumpForwardSpeed * jump,
  };
}

/**
 * Movement parameters after the snail's team techs: `crawlSpeed` (m/s), `maxClimbDegrees`
 * (above 90 means sheer walls) and `jumpDistance` (multiplier on the horizontal jump speed).
 */
function techMovementConfig(ctx: SimContext, snail: Snail, config: MovementConfig): MovementConfig {
  if (!ctx.techs) return config;
  const { state, techs } = ctx;
  const id = snail.teamId;
  const base = (config.maxSlope * 180) / Math.PI;
  const climb = (teamStat(state, techs, id, 'maxClimbDegrees', base) * Math.PI) / 180;
  return {
    ...config,
    crawlSpeed: teamStat(state, techs, id, 'crawlSpeed', config.crawlSpeed),
    maxSlope: Math.min(CLING_LIMIT, climb),
    wallClimb: config.wallClimb || climb > Math.PI / 2,
    jumpForwardSpeed: teamStat(state, techs, id, 'jumpDistance', 1) * config.jumpForwardSpeed,
  };
}

/**
 * Jump request in mid-air: a full jump just after leaving a ledge, an extra jump when the team's
 * `jumpCharges` (base 1) allow one, otherwise remembered for the touchdown.
 */
function tryAirJump(ctx: SimContext, snail: Snail, config: MovementConfig): void {
  const intent = snail.moveIntent;
  if (!intent?.jumpRequested) return;
  intent.jumpRequested = false;
  delete intent.backflipRequested;
  const cfg = techMovementConfig(ctx, snail, config);
  const coyote = (snail.motion?.coyote ?? 0) > 0;
  const charges = Math.floor(teamStat(ctx.state, ctx.techs, snail.teamId, 'jumpCharges', 1));
  const used = snail.jumpsUsed ?? 1;
  if (!coyote && used >= charges) {
    snail.motion = { ...snail.motion, buffer: cfg.jumpBuffer };
    return;
  }
  const fromY = snail.airborneFromY ?? snail.position.y;
  startAirborne(snail, jumpVelocity(snail, cfg), true);
  snail.airborneFromY = fromY;
  snail.jumpsUsed = coyote ? 1 : used + 1;
  ctx.emit({ type: 'snailJumped', snailId: snail.id, air: !coyote });
}

/** A high hop backwards: fixed apex and reach, derived from gravity. */
function startBackflip(ctx: SimContext, snail: Snail, cfg: MovementConfig): void {
  const up = Math.sqrt(2 * cfg.gravity * cfg.backflipHeight);
  const back = cfg.backflipDistance / ((2 * up) / cfg.gravity);
  const f = facingVector(snail);
  startAirborne(snail, { x: -f.x * back, y: up, z: -f.z * back });
  snail.flipping = true;
  ctx.emit({ type: 'snailJumped', snailId: snail.id, air: false, flip: true });
}

/** Counts down a backflip recovery, dropping any request made meanwhile. */
function recovering(ctx: SimContext, snail: Snail): boolean {
  if (snail.recovery === undefined) return false;
  snail.recovery -= ctx.dt;
  if (snail.recovery <= 0) delete snail.recovery;
  if (snail.moveIntent) {
    snail.moveIntent.jumpRequested = false;
    delete snail.moveIntent.backflipRequested;
  }
  return true;
}

/** Consumes a jump or backflip request; true when the snail left the ground. */
function takeOff(ctx: SimContext, snail: Snail, cfg: MovementConfig): boolean {
  const intent = snail.moveIntent;
  if (intent?.backflipRequested) {
    delete intent.backflipRequested;
    intent.jumpRequested = false;
    startBackflip(ctx, snail, cfg);
    return true;
  }
  if (!intent?.jumpRequested) return false;
  intent.jumpRequested = false;
  startAirborne(snail, jumpVelocity(snail, cfg), true);
  ctx.emit({ type: 'snailJumped', snailId: snail.id, air: false });
  return true;
}

/** Turns by the stick: fine near the centre, quick at full deflection. */
function applyTurn(ctx: SimContext, snail: Snail, cfg: MovementConfig): void {
  const turn = snail.moveIntent?.turn ?? 0;
  if (turn === 0) return;
  const eased = turn * (0.35 + 0.65 * Math.abs(turn));
  setFacing(snail, snail.facing + eased * cfg.turnRate * ctx.dt);
}

/** The smoothed signed crawl speed after this tick. */
function accelerate(ctx: SimContext, snail: Snail, cfg: MovementConfig): number {
  const intent = snail.moveIntent;
  const want = (intent?.direction ?? 0) * (intent?.magnitude ?? 1) * cfg.crawlSpeed;
  const now = snail.motion?.speed ?? 0;
  const gaining = Math.abs(want) > Math.abs(now) && want * now >= 0;
  const max = (gaining ? cfg.acceleration : cfg.deceleration) * ctx.dt;
  return now + Math.min(max, Math.max(-max, want - now));
}

/** A knocked snail sliding to a halt. */
function skid(ctx: SimContext, snail: Snail, cfg: MovementConfig): void {
  const v = snail.velocity;
  const speed = Math.hypot(v.x, v.z);
  const slowed = speed - cfg.skidDeceleration * ctx.dt;
  const left = slowed > SKID_STOP ? slowed : 0;
  const heading = { x: v.x / speed, y: 0, z: v.z / speed };
  const motion = (snail.motion ??= {});
  const hit = crawl(ctx, snail, motion, heading, speed * ctx.dt, cfg, false);
  delete motion.climbing;
  if (hit === 'fell') startAirborne(snail, { x: v.x, y: 0, z: v.z });
  else snail.velocity = hit === 'blocked' ? { x: 0, y: 0, z: 0 } : scale(heading, left);
}

/** Leaves the ground after support vanished under a crawling or resting snail. */
function fall(ctx: SimContext, snail: Snail, velocity: Vec3, cfg: MovementConfig): void {
  const p = snail.position;
  // Resting on something too steep: slide off it, outwards and down.
  const n = ctx.terrain.normal(p);
  const onSteep = !isFree(ctx.terrain, add(p, { x: 0, y: -0.1, z: 0 }), cfg.radius);
  const out = onSteep ? { x: n.x, y: 0, z: n.z } : { x: 0, y: 0, z: 0 };
  startAirborne(snail, add(velocity, scale(out, 1.5)));
  snail.motion = { coyote: cfg.coyoteTime };
}

function stepGrounded(ctx: SimContext, snail: Snail, cfg: MovementConfig): void {
  if (Math.hypot(snail.velocity.x, snail.velocity.z) > SKID_STOP) {
    skid(ctx, snail, cfg);
    return;
  }
  if (recovering(ctx, snail) || takeOff(ctx, snail, cfg)) return;
  applyTurn(ctx, snail, cfg);
  const speed = accelerate(ctx, snail, cfg);
  if (speed === 0) {
    delete snail.motion;
    const off = settle(ctx, snail, cfg) ? perchedAtFoot(ctx, snail.position, cfg) : STILL;
    if (off) fall(ctx, snail, off, cfg);
    return;
  }
  const motion: SnailMotion = (snail.motion ??= {});
  motion.speed = speed;
  const heading = scale(facingVector(snail), Math.sign(speed));
  const ds = Math.abs(speed) * edgeCaution(ctx, snail.position, heading, cfg) * ctx.dt;
  const pushed = motion.push ?? 0;
  const held = motion.edge !== undefined;
  const result = crawl(ctx, snail, motion, heading, ds, cfg, true);
  if (result === 'fell') fall(ctx, snail, scale(heading, Math.abs(speed)), cfg);
  announceRefusal(ctx, snail, result, pushed, held);
}

/** Says once, per attempt, that the snail will not go that way: a wall, or the edge guard. */
function announceRefusal(
  ctx: SimContext,
  snail: Snail,
  result: CrawlResult,
  pushed: number,
  held: boolean,
): void {
  if (result !== 'blocked') return;
  const edge = !held && snail.motion?.edge !== undefined;
  const wall = pushed < BLOCKED_NOTICE && (snail.motion?.push ?? 0) >= BLOCKED_NOTICE;
  if (edge || wall) {
    ctx.emit({ type: 'climbBlocked', snailId: snail.id, reason: edge ? 'edge' : 'wall' });
  }
}

/** Result of `snapToGround`. */
export interface Snap {
  position: Vec3;
  /** True when the slope is climbable and the sphere is free of terrain. */
  ok: boolean;
}

/** Finds the resting position near `p`; null if there is no ground within step height. */
export function snapToGround(ctx: SimContext, p: Vec3, cfg: MovementConfig): Snap | null {
  const lifted = { x: p.x, y: p.y + cfg.stepHeight, z: p.z };
  const free = isFree(ctx.terrain, lifted, cfg.radius);
  const start = free ? lifted : pushOut(ctx.terrain, p, cfg.radius);
  const rest = dropToRest(ctx.terrain, start, cfg.radius, 2 * cfg.stepHeight);
  if (!rest) return null;
  const ok =
    ctx.terrain.normal(rest).y >= Math.cos(cfg.maxSlope) && isFree(ctx.terrain, rest, cfg.radius);
  return { position: rest, ok };
}
