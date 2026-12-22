/** Tiny helpers that build vertex-coloured low-poly geometry for code-built scenery. */
import * as THREE from 'three';

/** Placement of one primitive inside a model. */
export interface Xform {
  at?: readonly [number, number, number];
  /** Euler angles (radians), applied X then Y then Z. */
  rot?: readonly [number, number, number];
  scale?: number | readonly [number, number, number];
}

/** Colour (24-bit) or a function of the vertex position in the primitive's own frame. */
export type Paint = number | ((p: THREE.Vector3) => number);

/**
 * Non-indexed copy of `geo` with a `color` attribute, moved into place. Faceted normals are
 * recomputed unless `smooth` keeps the primitive's own. The input is disposed.
 */
export function part(
  geo: THREE.BufferGeometry,
  paint: Paint,
  xf: Xform = {},
  smooth = false,
): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (g !== geo) geo.dispose();
  const pos = g.getAttribute('position');
  const colors = new Float32Array(pos.count * 3);
  const p = new THREE.Vector3();
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i += 3) {
    p.set(0, 0, 0);
    for (let k = 0; k < 3; k++) {
      p.x += pos.getX(i + k) / 3;
      p.y += pos.getY(i + k) / 3;
      p.z += pos.getZ(i + k) / 3;
    }
    c.set(typeof paint === 'number' ? paint : paint(p));
    for (let k = 0; k < 3; k++) c.toArray(colors, (i + k) * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.deleteAttribute('uv');
  if (!smooth) g.computeVertexNormals();
  const s = xf.scale ?? 1;
  const [sx, sy, sz] = typeof s === 'number' ? [s, s, s] : s;
  g.scale(sx, sy, sz);
  const [rx, ry, rz] = xf.rot ?? [0, 0, 0];
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  if (rz) g.rotateZ(rz);
  const [x, y, z] = xf.at ?? [0, 0, 0];
  g.translate(x, y, z);
  return g;
}

/** Concatenates parts (position, normal, color) into one geometry and disposes them. */
export function merge(parts: readonly THREE.BufferGeometry[]): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'color']) {
    const total = parts.reduce((n, g) => n + g.getAttribute(name).array.length, 0);
    const data = new Float32Array(total);
    let o = 0;
    for (const g of parts) {
      const a = g.getAttribute(name).array as Float32Array;
      data.set(a, o);
      o += a.length;
    }
    out.setAttribute(name, new THREE.BufferAttribute(data, 3));
  }
  for (const g of parts) g.dispose();
  out.computeBoundingSphere();
  return out;
}

/** A tube along points, with a radius that tapers from `r0` to `r1`. */
export function stem(
  points: readonly (readonly [number, number, number])[],
  r0: number,
  r1: number,
  paint: Paint,
  sides = 5,
): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  const n = points.length - 1;
  for (let i = 0; i < n; i++) {
    const a = new THREE.Vector3(...(points[i] as [number, number, number]));
    const b = new THREE.Vector3(...(points[i + 1] as [number, number, number]));
    const d = b.clone().sub(a);
    const len = d.length();
    const top = r0 + ((r1 - r0) * (i + 1)) / n;
    const bottom = r0 + ((r1 - r0) * i) / n;
    const g = new THREE.CylinderGeometry(top, bottom, len * 1.04, sides, 1, true);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d.normalize()));
    g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    parts.push(part(g, paint, {}, true));
  }
  return merge(parts);
}

/** Flat double-sided polygon leaf/petal lying in the XZ plane, pointing along +X. */
export function blade(
  length: number,
  width: number,
  lift: number,
  paint: Paint,
  xf: Xform = {},
): THREE.BufferGeometry {
  const pts: [number, number, number][] = [
    [0, 0, 0],
    [length * 0.35, lift * 0.7, -width / 2],
    [length * 0.75, lift, -width * 0.36],
    [length, lift * 0.8, 0],
    [length * 0.75, lift, width * 0.36],
    [length * 0.35, lift * 0.7, width / 2],
  ];
  const v: number[] = [];
  for (let i = 1; i < pts.length - 1; i++) {
    const [a, b, c] = [pts[0], pts[i], pts[i + 1]] as [number, number, number][];
    v.push(...[a, b, c, a, c, b].flatMap((p) => [...(p ?? [])]));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  // Light both faces from above so petals and leaves never go black underneath.
  const nm = g.getAttribute('normal');
  for (let i = 0; i < nm.count; i++)
    if (nm.getY(i) < 0) {
      nm.setXYZ(i, -nm.getX(i), -nm.getY(i), -nm.getZ(i));
    }
  return part(g, paint, xf, true);
}
