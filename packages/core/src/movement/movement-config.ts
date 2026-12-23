import { GRAVITY } from '../physics/ballistics.js';

/** Apex height (m) and level reach (m) of a standing jump. */
const JUMP_HEIGHT = 2.2;
const JUMP_REACH = 3.5;
const JUMP_UP = Math.sqrt(2 * GRAVITY * JUMP_HEIGHT);

/** Tunable snail movement parameters (metres, seconds, radians). */
export interface MovementConfig {
  /** Crawl speed along the surface in m/s at full stick. */
  crawlSpeed: number;
  /** How fast the crawl speed builds up, in m/s^2. */
  acceleration: number;
  /** How fast the crawl speed dies away, in m/s^2. */
  deceleration: number;
  /** Steepest surface a snail clings to: angle between surface normal and +Y, radians. */
  maxSlope: number;
  /** True when the snail can crawl up sheer walls anywhere, not only out of holes. */
  wallClimb: boolean;
  /** Speed of pulling up over a ledge or out of a hole, in m/s. */
  climbSpeed: number;
  /** Horizontal jump speed along the facing direction in m/s. */
  jumpForwardSpeed: number;
  /** Initial upward jump speed in m/s. */
  jumpUpSpeed: number;
  /** Turn speed of a jump in mid-air at full turn input, rad/s. */
  airTurnRate: number;
  /** Seconds after leaving a ledge during which a jump still works. */
  coyoteTime: number;
  /** Seconds an early jump press is remembered before touchdown. */
  jumpBuffer: number;
  /** Apex height of a backflip in metres. */
  backflipHeight: number;
  /** Distance a backflip carries the snail backwards on flat ground, in metres. */
  backflipDistance: number;
  /** Seconds a snail needs after landing a backflip. */
  backflipRecovery: number;
  /** Collision sphere radius of a snail in metres. */
  radius: number;
  /** Largest ledge a snail crawls over, in metres. */
  stepHeight: number;
  /** Turn speed at full turn input in rad/s. */
  turnRate: number;
  /** A drop at least this deep (m), or into water, stops a crawling snail at the edge. */
  edgeDrop: number;
  /** Seconds the player must keep pushing before a snail crawls over such an edge. */
  edgeHold: number;
  /** Deceleration of a knocked snail skidding along the ground, m/s^2. */
  skidDeceleration: number;
  /** Gravity acceleration in m/s^2 while airborne. */
  gravity: number;
}

/** Default movement configuration. */
export const DEFAULT_MOVEMENT_CONFIG: MovementConfig = {
  crawlSpeed: 1.5,
  acceleration: 12,
  deceleration: 20,
  maxSlope: (75 * Math.PI) / 180,
  wallClimb: false,
  climbSpeed: 1.6,
  jumpForwardSpeed: (JUMP_REACH * GRAVITY) / (2 * JUMP_UP),
  jumpUpSpeed: JUMP_UP,
  airTurnRate: 1.2,
  coyoteTime: 0.12,
  jumpBuffer: 0.15,
  backflipHeight: 2.5,
  backflipDistance: 1.2,
  backflipRecovery: 0.8,
  radius: 0.5,
  stepHeight: 0.6,
  turnRate: 3,
  edgeDrop: 3,
  edgeHold: 0.4,
  skidDeceleration: 14,
  gravity: GRAVITY,
};
