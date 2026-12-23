/** A position in the scene. */
interface Point {
  x: number;
  y: number;
  z: number;
}

/**
 * The snails that stand between the movement camera and its snail, close to the lens: any within
 * 3.5 m of it, or a little further and across the middle of the picture.
 */
export function crowdingSnails(
  eye: Point,
  active: Point,
  others: readonly (Point & { id: string })[],
): string[] {
  const d = { x: active.x - eye.x, y: active.y + 0.6 - eye.y, z: active.z - eye.z };
  const length = Math.max(0.1, Math.hypot(d.x, d.y, d.z));
  return others
    .filter((o) => {
      const v = { x: o.x - eye.x, y: o.y + 0.6 - eye.y, z: o.z - eye.z };
      const away = Math.hypot(v.x, v.y, v.z);
      const depth = (v.x * d.x + v.y * d.y + v.z * d.z) / length;
      if (depth <= 0 || depth >= length - 0.8) return false;
      const off = Math.sqrt(Math.max(0, away * away - depth * depth));
      return away < 3.5 || (away < 5.5 && off < depth * 0.5);
    })
    .map((o) => o.id);
}
