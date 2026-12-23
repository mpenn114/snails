/** Slowest crawl a just-moved stick asks for, as a share of full speed. */
const MIN_SPEED = 0.3;

/**
 * Analogue crawl speed (0..1) for a stick pushed `distance` px from its centre: gentle near the
 * dead zone, full at the rim, in tenths so a resting thumb does not send a stream of moves.
 */
export function stickSpeed(distance: number, radius: number, deadzone: number): number {
  const t = Math.min(1, Math.max(0, (distance - deadzone) / Math.max(1, radius - deadzone)));
  return Math.round((MIN_SPEED + (1 - MIN_SPEED) * t ** 1.5) * 10) / 10;
}
