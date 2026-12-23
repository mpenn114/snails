/** Aim directions as the player turns them: elevation and world yaw, in radians. */
export interface AimDirection {
  angle: number;
  facing: number;
}

/** Vertical field of view (radians) of the phone camera: one screen height of drag turns this. */
const VIEW_FOV = Math.PI / 3;
/** Drag speed (px/ms) at which the view follows the finger 1:1. */
const ONE_TO_ONE_SPEED = 0.7;
const MIN_GAIN = 0.3;
const MAX_GAIN = 1.8;
/** One tap on a nudge arrow (radians): half a degree. */
export const NUDGE_STEP = Math.PI / 360;

/** Gain of a drag moving at `speed` px/ms: slow drags are finer, quick ones reach further. */
export function dragGain(speed: number): number {
  if (!Number.isFinite(speed)) return 1;
  return Math.min(MAX_GAIN, Math.max(MIN_GAIN, speed / ONE_TO_ONE_SPEED));
}

/** Yaw kept in [-PI, PI). */
export function wrapYaw(a: number): number {
  const turn = Math.PI * 2;
  return ((((a + Math.PI) % turn) + turn) % turn) - Math.PI;
}

/** Turns by yaw and pitch deltas: positive `right` looks right, positive `up` raises the aim. */
export function turnAim(from: AimDirection, right: number, up: number): AimDirection {
  return {
    facing: wrapYaw(from.facing - right),
    angle: Math.min(Math.PI / 2, Math.max(-Math.PI / 2, from.angle + up)),
  };
}

/**
 * A finger moving by (dx, dy) px in `ms` milliseconds on a view `height` px tall: like looking
 * around, so dragging right turns right and dragging up aims higher.
 */
export function dragAim(
  from: AimDirection,
  dx: number,
  dy: number,
  ms: number,
  height: number,
): AimDirection {
  const speed = Math.hypot(dx, dy) / Math.max(8, ms);
  const perPixel = (VIEW_FOV / Math.max(200, height)) * dragGain(speed);
  return turnAim(from, dx * perPixel, -dy * perPixel);
}
