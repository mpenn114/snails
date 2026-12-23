import { Vector4 } from 'three';

/**
 * Where to warn about ground too steep to climb: xyz is the active snail, w the strength (0 = off).
 * One uniform shared by every terrain material, since a page shows one match.
 */
export const steepHint = { value: new Vector4(0, 0, 0, 0) };

/** Shows the warning tint round the snail being controlled, or hides it. */
export function hintSteepGround(
  snail: { position: { x: number; y: number; z: number }; grounded?: boolean } | undefined,
): void {
  if (!snail) {
    steepHint.value.w = 0;
    return;
  }
  const p = snail.position;
  steepHint.value.set(p.x, p.y, p.z, 1);
}
