/**
 * Small modelling kit for hats: primitives painted with one colour, positioned and merged into a
 * single vertex-coloured geometry. Hat space: origin where the hat touches the head, +Y up,
 * +X forwards; the head there is about 0.2 m in radius.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { paint } from '../body-util.js';

let detail = 1;

/** Sets the tessellation of the primitives that follow: full for LOD 0, coarse for LOD 1. */
export function setDetail(lod: 0 | 1): void {
  detail = lod === 0 ? 1 : 0.5;
}

/** A segment count at the current level of detail. */
export const res = (n: number): number => Math.max(3, Math.round(n * detail));

/** Placement of a part. */
export interface Place {
  at?: readonly [number, number, number];
  /** Euler rotation in radians. */
  rot?: readonly [number, number, number];
  scale?: readonly [number, number, number];
}

/** Paints and places a primitive (consumes `g`). */
export function part(g: THREE.BufferGeometry, colour: number, p: Place = {}): THREE.BufferGeometry {
  g.deleteAttribute('uv');
  const out = g.index ? g.toNonIndexed() : g;
  if (out !== g) g.dispose();
  if (p.scale) out.scale(...(p.scale as [number, number, number]));
  if (p.rot) out.applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(...p.rot)));
  if (p.at) out.translate(...(p.at as [number, number, number]));
  return paint(out, new THREE.Color(colour));
}

/** Surface of revolution from `[radius, height]` points, listed bottom to top. */
export function lathe(
  points: readonly (readonly [number, number])[],
  colour: number,
  p: Place = {},
  segs = 24,
): THREE.BufferGeometry {
  return part(
    new THREE.LatheGeometry(
      points.map(([r, y]) => new THREE.Vector2(r, y)),
      res(segs),
    ),
    colour,
    p,
  );
}

/** Rounded-ish box. */
export function box(
  w: number,
  h: number,
  d: number,
  colour: number,
  p: Place = {},
): THREE.BufferGeometry {
  return part(new THREE.BoxGeometry(w, h, d), colour, p);
}

/** Cylinder or cone (top radius first). */
export function cyl(
  rTop: number,
  rBottom: number,
  h: number,
  colour: number,
  p: Place = {},
  segs = 20,
): THREE.BufferGeometry {
  return part(new THREE.CylinderGeometry(rTop, rBottom, h, res(segs)), colour, p);
}

/** Sphere. */
export function ball(r: number, colour: number, p: Place = {}, segs = 12): THREE.BufferGeometry {
  return part(
    new THREE.SphereGeometry(r, Math.max(4, res(segs)), Math.max(3, res(segs * 0.7))),
    colour,
    p,
  );
}

/** Torus lying flat (ring around +Y). */
export function ring(
  r: number,
  tube: number,
  colour: number,
  p: Place = {},
  arc = Math.PI * 2,
): THREE.BufferGeometry {
  const g = new THREE.TorusGeometry(r, tube, res(8), res(28), arc);
  g.rotateX(Math.PI / 2);
  return part(g, colour, p);
}

/** Merges parts into one geometry with smooth enough normals (consumes the parts). */
export function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!g) throw new Error('hat merge failed');
  return g;
}
