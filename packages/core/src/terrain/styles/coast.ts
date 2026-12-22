import { smoothstep as smoothstepImport } from './shared.js';

// Bound locally: test transforms turn every use of an import into a getter call, and these are
// used once or more per cell.
const smoothstep = smoothstepImport;

/** A sea stack: a tall, irregular rock pillar standing in the water. Lengths in cells unless noted. */
export interface Stack {
  x: number;
  z: number;
  /** Base radius (cells). */
  r: number;
  /** Absolute world height of the top (m). */
  top: number;
  /** Horizontal lean (cells per metre of height). */
  leanX: number;
  leanZ: number;
  /** Phases (radians) of the wobble of the outline. */
  phase1: number;
  phase2: number;
  /** Heights above the water (m) where the pillar steps in (ledges). */
  ledge1: number;
  ledge2: number;
}

/** A natural rock arch: a bent torus segment, both feet in the water or on the shore. Metres. */
export interface Arch {
  /** Centre of the ring on the water surface. */
  x: number;
  z: number;
  /** Unit direction of the arch's span in the x/z plane. */
  ux: number;
  uz: number;
  /** Ring radius (m), tube radius (m) and the height of the ring centre (m). */
  ring: number;
  tube: number;
  y0: number;
  phase: number;
}

/**
 * True when the pillar is certainly at least `limit` metres away from the cell: it is above the
 * top, or outside the widest the outline can get (wobble at most 1.25 times the base radius).
 */
export function stackBeyond(
  s: Stack,
  cs: number,
  x: number,
  y: number,
  z: number,
  limit: number,
): boolean {
  const yy = y * cs;
  if (yy - s.top >= limit) return true;
  const wide = s.r * 1.26 + limit / cs;
  return Math.abs(x - s.x - s.leanX * yy) >= wide || Math.abs(z - s.z - s.leanZ * yy) >= wide;
}

/** Signed distance (m, negative inside) to an irregular, tapering, leaning pillar. */
export function stackDistance(s: Stack, cs: number, x: number, y: number, z: number): number {
  const reach = s.r * 1.7 + 0.1 * s.top;
  if (Math.abs(x - s.x) > reach || Math.abs(z - s.z) > reach) return 1e3;
  const yy = y * cs;
  const t = Math.min(1, Math.max(0, (yy - 2) / (s.top - 2)));
  const cx = s.x + s.leanX * yy;
  const cz = s.z + s.leanZ * yy;
  const dx = x - cx;
  const dz = z - cz;
  const ang = Math.atan2(dz, dx);
  const wob =
    1 + 0.16 * Math.sin(3 * ang + s.phase1 + yy * 0.35) + 0.09 * Math.sin(5 * ang + s.phase2);
  const l1 = 1 - 0.3 * smoothstep(s.ledge1 - 0.4, s.ledge1 + 0.4, yy);
  const l2 = 1 - 0.22 * smoothstep(s.ledge2 - 0.4, s.ledge2 + 0.4, yy);
  const rad = s.r * (1 - 0.35 * t) * wob * l1 * l2;
  const out = Math.hypot(dx, dz);
  const side = (out - rad) * cs;
  // Rounded, slightly sloping top.
  return Math.max(side, yy - s.top + 0.6 * smoothstep(0, 1, out / (rad + 1e-6)));
}

/** Signed distance (m, negative inside) to the arch: a warped torus half, cut below the sea floor. */
export function archDistance(a: Arch, cs: number, x: number, y: number, z: number): number {
  const dx = x * cs - a.x;
  const dz = z * cs - a.z;
  const reach = a.ring + a.tube * 2 + 3;
  if (Math.abs(dx) > reach || Math.abs(dz) > reach) return 1e3;
  const u = dx * a.ux + dz * a.uz;
  // Bend the span sideways and thicken/thin the tube along it.
  const v = -dx * a.uz + dz * a.ux - 0.9 * Math.sin(u * 0.45 + a.phase);
  const yy = y * cs - a.y0;
  const tube = a.tube * (1 + 0.22 * Math.sin(u * 1.1 + a.phase * 2) * Math.cos(yy * 0.9));
  const d = Math.hypot(Math.hypot(u, yy) - a.ring, v) - tube;
  return Math.max(d, -(yy + 1.6));
}

/** Bit of a {@link reachMasks} entry saying the arch is within reach of the column. */
export const ARCH_BIT = 1 << 30;

/**
 * Per column (row-major, z * nx + x), which features can come within `limit` metres of any of
 * its `ny` cells: bit i for stack i, {@link ARCH_BIT} for the arch. Cleared bits are certain,
 * so the cells of the column can skip those features.
 */
export function reachMasks(
  stacks: readonly Stack[],
  arch: Arch,
  size: { nx: number; ny: number; nz: number; cellSize: number },
  limit: number,
): Int32Array {
  const { nx, nz, cellSize: cs } = size;
  const height = (size.ny - 1) * cs;
  const out = new Int32Array(nx * nz);
  const reach = arch.ring + arch.tube * 2 + 3;
  for (let c = 0; c < out.length; c++) {
    const x = c % nx;
    const z = Math.floor(c / nx);
    let mask = 0;
    stacks.forEach((s, i) => {
      const wide = s.r * 1.26 + limit / cs;
      const near = (v: number, at: number, lean: number): boolean =>
        v - at - Math.max(0, lean * height) < wide && at + Math.min(0, lean * height) - v < wide;
      if (near(x, s.x, s.leanX) && near(z, s.z, s.leanZ)) mask |= 1 << i;
    });
    if (Math.abs(x * cs - arch.x) <= reach && Math.abs(z * cs - arch.z) <= reach) mask |= ARCH_BIT;
    out[c] = mask;
  }
  return out;
}

/** True when the cell lies close to one of the column's features (for rock material). */
export function nearRock(
  stacks: readonly Stack[],
  arch: Arch,
  cs: number,
  x: number,
  y: number,
  z: number,
  mask: number,
): boolean {
  if (mask === 0) return false;
  const yy = y * cs;
  for (let i = 0; i < stacks.length; i++) {
    const s = stacks[i] as Stack;
    if ((mask & (1 << i)) === 0 || stackBeyond(s, cs, x, y, z, 1.5)) continue;
    if (stackDistance(s, cs, x, y, z) < 1.5) return true;
  }
  if ((mask & ARCH_BIT) === 0) return false;
  if (Math.abs(yy - arch.y0) > arch.ring + arch.tube * 1.23 + 1.2) return false;
  return archDistance(arch, cs, x, y, z) < 1.2;
}
