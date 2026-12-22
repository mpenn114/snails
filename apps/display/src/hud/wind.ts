/** Wind strength (m/s^2) that fills the strength meter; matches the content default maximum. */
export const WIND_FULL = 10;

/**
 * Screen angle of the wind in degrees: 0 points up (away from the camera), 90 right.
 * @param direction wind direction in radians (0 = +X, PI/2 = -Z, the core convention)
 * @param forward camera forward vector (only x and z matter)
 */
export function windScreenDegrees(direction: number, forward: { x: number; z: number }): number {
  const len = Math.hypot(forward.x, forward.z) || 1;
  const fx = forward.x / len;
  const fz = forward.z / len;
  const wx = Math.cos(direction);
  const wz = -Math.sin(direction);
  const along = wx * fx + wz * fz;
  const across = wx * -fz + wz * fx;
  return (Math.atan2(across, along) * 180) / Math.PI;
}

/** Shortest-way angle continuation so a CSS transition never spins the long way round. */
export function unwrapDegrees(previous: number, next: number): number {
  return previous + ((((next - previous) % 360) + 540) % 360) - 180;
}

/** Number of lit chevrons (0..4) and a word for the strength. */
export function windLevel(strength: number): { bars: number; word: string } {
  const f = Math.max(0, strength) / WIND_FULL;
  const bars = strength < 0.3 ? 0 : Math.min(4, Math.max(1, Math.ceil(f * 4)));
  const word = ['CALM', 'BREEZE', 'WINDY', 'GUSTY', 'GALE'][bars] as string;
  return { bars, word };
}
