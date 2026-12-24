/**
 * Unit vector of the active snail's facing projected onto the screen (x right, y down, like
 * pointer coordinates). Side view facing right is `(1, 0)`; a camera behind the snail gives
 * `(0, -1)` (forward is screen-up).
 */
export interface ScreenFacing {
  x: number;
  y: number;
}

/** Facing used until a snapshot names the active snail: side view, facing screen-right. */
export const DEFAULT_SCREEN_FACING: ScreenFacing = { x: 1, y: 0 };

/**
 * Projects the snail's facing (core yaw `f`, direction `(cos f, -sin f)` in x/z) into screen
 * space for the render rig's camera yaw `c` (camera offset `(cos c, sin c)` from its target,
 * looking at it, so screen-right is `(sin c, -cos c)` and screen-up is `-(cos c, sin c)`).
 * Result: `(sin(f + c), cos(f + c))` in screen coordinates (y down).
 */
export function screenFacing(facingYaw: number, cameraYaw: number): ScreenFacing {
  const a = facingYaw + cameraYaw;
  return { x: Math.sin(a), y: Math.cos(a) };
}

/** The stick must point further than this from the snail's heading before it backs up... */
const REVERSE_FROM = (135 * Math.PI) / 180;
/** ...and come back within this before it goes forwards again. */
const REVERSE_UNTIL = (110 * Math.PI) / 180;
/** Angles off the heading that do not turn, and that turn at full rate (radians). */
const TURN_FROM = (8 * Math.PI) / 180;
const TURN_FULL = (60 * Math.PI) / 180;

/** Signed angle from the snail's on-screen facing to the stick; positive turns it that way. */
function stickAngle(dx: number, dy: number, facing: ScreenFacing): number {
  return Math.atan2(dx * facing.y - dy * facing.x, dx * facing.x + dy * facing.y);
}

/**
 * Crawl direction for a thumb offset (px): forwards (`right` on the wire, core move is
 * facing-relative) wherever the stick points, except clearly behind the snail, which backs it up
 * (`left`). Both the reversal and the dead zone have hysteresis, so a wobbling thumb never flips.
 */
export function stickToWireMove(
  dx: number,
  dy: number,
  facing: ScreenFacing,
  deadzone: number,
  previous: 'left' | 'right' | 'stop' = 'stop',
): 'left' | 'right' | 'stop' {
  const threshold = previous === 'stop' ? deadzone : deadzone * 0.6;
  if (Math.hypot(dx, dy) < threshold) return 'stop';
  const limit = previous === 'left' ? REVERSE_UNTIL : REVERSE_FROM;
  return Math.abs(stickAngle(dx, dy, facing)) > limit ? 'left' : 'right';
}

/**
 * Turn input (-1..1, quantised to 0.1) that brings the snail's leading end round to the stick:
 * its head when crawling forwards, its tail when backing. Positive turns the snail
 * counter-clockwise seen from above (core yaw increases): with the snail facing screen-right that
 * is stick-up, and with the camera behind the snail it is stick-left.
 */
export function stickToTurn(
  dx: number,
  dy: number,
  facing: ScreenFacing,
  deadzone: number,
  direction: 'left' | 'right' | 'stop' = 'right',
): number {
  if (direction === 'stop' || Math.hypot(dx, dy) < deadzone * 0.6) return 0;
  let angle = stickAngle(dx, dy, facing);
  if (direction === 'left') angle -= Math.sign(angle) * Math.PI;
  const v = Math.min(1, Math.max(0, (Math.abs(angle) - TURN_FROM) / (TURN_FULL - TURN_FROM)));
  return v === 0 ? 0 : (Math.sign(angle) * Math.round(v * 10)) / 10;
}

/** Two-axis joystick move as sent on the wire. */
export interface StickMove {
  direction: 'left' | 'right' | 'stop';
  turn: number;
}

/** Combines `stickToWireMove` (crawl direction) and `stickToTurn` (steering) into one move. */
export function stickToMove(
  dx: number,
  dy: number,
  facing: ScreenFacing,
  deadzone: number,
  previous: StickMove['direction'] = 'stop',
): StickMove {
  const direction = stickToWireMove(dx, dy, facing, deadzone, previous);
  return { direction, turn: stickToTurn(dx, dy, facing, deadzone, direction) };
}
