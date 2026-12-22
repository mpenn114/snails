/**
 * Seats a grounded snail on the real terrain: a vertical offset for the whole body plus height
 * corrections for the tail, nose and sides that the body shader bends the foot by. Cosmetic only.
 */
import * as THREE from 'three';

/** Height of the terrain surface at (x, z), searched around `nearY`; null when none is found. */
export type SurfaceSampler = (x: number, nearY: number, z: number) => number | null;

/** How a snail sits: whole-body lift (world m) and foot bends (body-local m). */
export interface Seat {
  lift: number;
  tail: number;
  nose: number;
  left: number;
  right: number;
}

/** A flat seat. */
export const FLAT_SEAT: Readonly<Seat> = { lift: 0, tail: 0, nose: 0, left: 0, right: 0 };

/** Probe points of the foot in body space (metres before the render scale). */
const PROBES: Readonly<Record<'tail' | 'nose' | 'left' | 'right', readonly [number, number]>> = {
  tail: [-0.8, 0],
  nose: [0.72, 0],
  left: [0, 0.38],
  right: [0, -0.38],
};

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** Surface search over a solid test: marches down from just above `nearY`, then bisects. */
export function surfaceSampler(
  isSolid: (p: { x: number; y: number; z: number }) => boolean,
): SurfaceSampler {
  return (x, nearY, z) => {
    const top = nearY + 0.9;
    if (isSolid({ x, y: top, z })) return null;
    for (let y = top - 0.1; y > nearY - 1.4; y -= 0.1) {
      if (!isSolid({ x, y, z })) continue;
      let lo = y;
      let hi = y + 0.1;
      for (let i = 0; i < 5; i++) {
        const mid = (lo + hi) / 2;
        if (isSolid({ x, y: mid, z })) lo = mid;
        else hi = mid;
      }
      return lo;
    }
    return null;
  };
}

const probe = new THREE.Vector3();

/** The seat of a snail at `pos`, turned `facing` about +Y and tilted by `tilt`. */
export function computeSeat(
  surface: SurfaceSampler,
  pos: { x: number; y: number; z: number },
  facing: number,
  tilt: THREE.Quaternion,
  scale: number,
): Seat {
  const centre = surface(pos.x, pos.y, pos.z);
  const lift = centre === null ? 0 : clamp(centre - pos.y, -0.45, 0.2);
  const out: Seat = { ...FLAT_SEAT, lift };
  for (const key of ['tail', 'nose', 'left', 'right'] as const) {
    const [x, z] = PROBES[key];
    probe.set(
      (x * Math.cos(facing) + z * Math.sin(facing)) * scale,
      0,
      (z * Math.cos(facing) - x * Math.sin(facing)) * scale,
    );
    probe.applyQuaternion(tilt);
    const wx = pos.x + probe.x;
    const wy = pos.y + lift + probe.y;
    const wz = pos.z + probe.z;
    const ground = surface(wx, wy, wz);
    // Over an edge the foot droops a little rather than reaching into the void.
    out[key] = ground === null ? -0.12 : clamp((ground - wy) / scale, -0.32, 0.26);
  }
  return out;
}
