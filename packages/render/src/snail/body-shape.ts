/**
 * The snail's soft body as a signed distance function: a big round head, a plump neck, a foot
 * that tapers into a pointed tail and a scalloped skirt, all smoothly blended. The snail faces +X
 * with its sole on y = 0.
 */
import * as THREE from 'three';
import { PALETTE } from '../style/palette.js';
import { smooth, type Vec3 } from './body-util.js';
import type { Sdf } from './surface-nets.js';

/** X of the tail tip. */
export const BODY_TAIL_X = -1.02;
/** Body length (tail tip to nose) in metres. */
export const BODY_LENGTH = 1.9;
/** Head centre and radii (also used to place the face and hat). */
export const HEAD_CENTRE: Vec3 = [0.5, 0.56, 0];
export const HEAD_RADII: Vec3 = [0.35, 0.34, 0.37];
/** Point the head turns about. */
export const HEAD_PIVOT: Vec3 = [0.34, 0.36, 0];
/** Lower feelers: root, tip and radius (mirrored over z). */
const FEELER = { root: [0.72, 0.29, 0.18] as Vec3, tip: [0.86, 0.23, 0.27] as Vec3 };

/** Skin tones (from the palette). */
export const SKIN = new THREE.Color(PALETTE.snailSkin);
const BACK = new THREE.Color(PALETTE.snailBack);
const BELLY = new THREE.Color(PALETTE.snailRim);
const BLUSH = new THREE.Color(PALETTE.snailBlush);

/** Polynomial smooth minimum: union of two distances blended over `k` metres. */
const smin = (a: number, b: number, k: number): number => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};

/** Approximate ellipsoid distance. */
function ellipsoid(p: Vec3, c: Vec3, r: Vec3): number {
  const x = (p[0] - c[0]) / r[0];
  const y = (p[1] - c[1]) / r[1];
  const z = (p[2] - c[2]) / r[2];
  const k0 = Math.hypot(x, y, z);
  const k1 = Math.hypot(x / r[0], y / r[1], z / r[2]);
  return k1 === 0 ? -Math.min(...r) : (k0 * (k0 - 1)) / k1;
}

/** Capsule whose radius blends from `ra` at `a` to `rb` at `b`. */
function cone(p: Vec3, a: Vec3, b: Vec3, ra: number, rb: number): number {
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
  const t = Math.min(
    1,
    Math.max(
      0,
      (ap[0]! * ab[0]! + ap[1]! * ab[1]! + ap[2]! * ab[2]!) /
        (ab[0]! ** 2 + ab[1]! ** 2 + ab[2]! ** 2),
    ),
  );
  const d = Math.hypot(ap[0]! - ab[0]! * t, ap[1]! - ab[1]! * t, ap[2]! - ab[2]! * t);
  return d - (ra + (rb - ra) * t);
}

/** Wavy foot skirt: a thin, wide pad whose outline scallops. */
function skirt(p: Vec3): number {
  const wave = 1 + 0.055 * Math.sin(p[0] * 17 + 0.6);
  const front = smooth(-0.95, 0.0, p[0]);
  return ellipsoid(p, [-0.05, 0.045, 0], [0.87, 0.085, 0.43 * (0.45 + 0.55 * front) * wave]);
}

/** Signed distance to the whole body (negative inside). */
export const bodySdf: Sdf = (x, y, z) => {
  const p: Vec3 = [x, y, z];
  const m: Vec3 = [x, y, Math.abs(z)];
  let d = ellipsoid(p, [0.08, 0.12, 0], [0.72, 0.2, 0.36]);
  d = smin(d, cone(p, [-0.3, 0.14, 0], [BODY_TAIL_X + 0.05, 0.045, 0], 0.2, 0.035), 0.16);
  d = smin(d, skirt(p), 0.07);
  d = smin(d, cone(p, [0.28, 0.2, 0], [0.48, 0.48, 0], 0.27, 0.27), 0.14);
  d = smin(d, ellipsoid(p, HEAD_CENTRE, HEAD_RADII), 0.09);
  const feeler = cone(m, FEELER.root, FEELER.tip, 0.055, 0.042);
  d = smin(d, feeler, 0.035);
  return Math.max(d, -y);
};

/** Rosy cheek weight 0..1 at a point. */
function blush(p: Vec3): number {
  const d = Math.hypot(p[0] - 0.77, (p[1] - 0.47) * 1.35, Math.abs(p[2]) - 0.25);
  return 1 - smooth(0.035, 0.14, d);
}

/** Skin colour at a surface point with normal `n`: honey back, cream belly and skirt, blush. */
export function bodyColour(p: Vec3, n: Vec3): THREE.Color {
  const c = SKIN.clone().lerp(BACK, smooth(0.35, 0.95, n[1]) * (1 - smooth(0.0, 0.4, p[0])));
  const chest = smooth(0.15, 0.75, n[0]) * (1 - smooth(0.34, 0.5, p[1])) * smooth(0.2, 0.55, p[0]);
  const skirtTone = (1 - smooth(0.06, 0.17, p[1])) * 0.75;
  const feeler = smooth(0.8, 0.86, p[0]) * (1 - smooth(0.28, 0.34, p[1]));
  c.lerp(BELLY, Math.max(chest, skirtTone) * (1 - feeler));
  c.lerp(BLUSH, blush(p) * 0.85);
  // Soft freckles along the tail and back.
  const freckle =
    Math.max(0, Math.sin(p[0] * 31) * Math.sin(p[2] * 29 + 1) * Math.sin(p[1] * 37) - 0.45) * 1.6;
  c.lerp(BACK, freckle * (1 - smooth(-0.1, 0.15, p[0])) * smooth(0.1, 0.2, p[1]));
  // Lift the skirt, which the hemisphere light would otherwise turn muddy.
  return c.multiplyScalar(1 + 0.45 * (1 - smooth(0.04, 0.2, p[1])));
}

/** Body surface height (top) at the given x on the centre line. */
export function bodyTopY(x: number): number {
  for (let y = 1.2; y > 0; y -= 0.005) if (bodySdf(x, y, 0) <= 0) return y;
  return 0;
}

/** Half width of the body at `u` (0 = tail tip, 1 = nose): the widest |z| of the cross-section. */
export function bodyHalfWidth(u: number): number {
  const x = BODY_TAIL_X + u * BODY_LENGTH;
  let w = 0;
  for (let y = 0.02; y < 0.95; y += 0.03)
    for (let z = 0.6; z > w; z -= 0.01)
      if (bodySdf(x, y, z) <= 0) {
        w = z;
        break;
      }
  return w;
}

/** X of the frontmost surface point at height `y`, lateral offset `z` (ray from the front). */
export function faceX(y: number, z: number): number {
  let x = 1.25;
  for (let i = 0; i < 60; i++) {
    const d = bodySdf(x, y, z);
    if (d < 0.0015) break;
    x -= Math.max(0.002, d * 0.9);
  }
  return x;
}
