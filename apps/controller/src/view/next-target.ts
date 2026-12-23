/** A snail as far as target picking cares. */
export interface TargetSnail {
  id: string;
  position: { x: number; y: number; z: number };
  alive: boolean;
}

/** Yaw (the `Snail.facing` convention) from one point to another. */
export function yawToward(from: { x: number; z: number }, to: { x: number; z: number }): number {
  return Math.atan2(-(to.z - from.z), to.x - from.x);
}

/**
 * The enemy after `previous` in order of distance from `me` (the nearest first, wrapping round),
 * or null when nobody is left.
 */
export function nextTarget(
  teams: readonly { id: string; snails: readonly TargetSnail[] }[],
  me: string,
  previous: string | null,
): TargetSnail | null {
  const mine = teams.find((t) => t.snails.some((s) => s.id === me));
  const self = mine?.snails.find((s) => s.id === me);
  if (!self) return null;
  const range = (s: TargetSnail): number =>
    Math.hypot(s.position.x - self.position.x, s.position.z - self.position.z);
  const enemies = teams
    .filter((t) => t !== mine)
    .flatMap((t) => t.snails.filter((s) => s.alive))
    .sort((a, b) => range(a) - range(b));
  const at = enemies.findIndex((s) => s.id === previous);
  return enemies[(at + 1) % enemies.length] ?? null;
}
