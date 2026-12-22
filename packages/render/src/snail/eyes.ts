/**
 * Eye parts: a glossy iris with pupil and two highlights painted as spherical caps on the front
 * of the eyeball (so looking around is a clean rotation about the eye centre), eyelids and the
 * "knocked out" cross eyes.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PALETTE } from '../style/palette.js';
import { SKIN } from './body-shape.js';
import { paint } from './body-util.js';

/** Eyeball radius in metres. */
export const EYE_RADIUS = 0.168;

const INK = new THREE.Color(0x140d22);
const IRIS_RIM = new THREE.Color(0x123a5c);
const IRIS = new THREE.Color(0x2f9fc4);
const GLINT = new THREE.Color(0xffffff);

/** Cap of a sphere of radius `r` around +X with angular radius `angle`, optionally re-aimed. */
function cap(
  r: number,
  angle: number,
  colour: THREE.Color,
  segs: number,
  aim: readonly [number, number] = [0, 0],
): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(r, segs, Math.max(3, segs >> 2), 0, Math.PI * 2, 0, angle);
  g.rotateZ(-Math.PI / 2);
  g.rotateZ(aim[1]);
  g.rotateY(-aim[0]);
  g.deleteAttribute('uv');
  return paint(g, colour);
}

function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!g) throw new Error('eye merge failed');
  return g;
}

/** Iris, pupil and highlights, origin at the eye centre, looking along +X. */
export function buildIris(segs: number): THREE.BufferGeometry {
  const r = EYE_RADIUS;
  const n = Math.max(8, segs);
  return merge([
    cap(r + 0.0015, 0.8, IRIS_RIM, n),
    cap(r + 0.0035, 0.69, IRIS, n),
    cap(r + 0.0055, 0.46, INK, n),
    cap(r + 0.0095, 0.19, GLINT, n, [-0.3, 0.3]),
    cap(r + 0.0095, 0.09, GLINT, Math.max(6, n >> 1), [0.28, -0.26]),
  ]);
}

/** Skin coloured hemisphere (pole +Y) with a darker lash rim; rotate about Z to close. */
export function buildLid(segs: number, angle = Math.PI / 2): THREE.BufferGeometry {
  const n = Math.max(8, segs);
  const r = EYE_RADIUS * 1.075;
  const dome = new THREE.SphereGeometry(r, n, Math.max(4, n >> 1), 0, Math.PI * 2, 0, angle);
  dome.deleteAttribute('uv');
  const rim = new THREE.TorusGeometry(r * Math.sin(angle) * 0.995, 0.006, 4, n * 2);
  rim.rotateX(Math.PI / 2);
  rim.translate(0, r * Math.cos(angle), 0);
  rim.deleteAttribute('uv');
  const lash = new THREE.Color(PALETTE.snailBack).multiplyScalar(0.3);
  return merge([paint(dome, SKIN), paint(rim, lash)]);
}

/** Two crossed bars in front of the eyeball (knocked-out look). */
export function buildCross(): THREE.BufferGeometry {
  const bar = (a: number): THREE.BufferGeometry => {
    const g = new THREE.CapsuleGeometry(0.022, 0.17, 2, 6);
    g.rotateX(a);
    g.translate(EYE_RADIUS + 0.012, 0, 0);
    g.deleteAttribute('uv');
    return paint(g, INK);
  };
  return merge([bar(Math.PI / 4), bar(-Math.PI / 4)]);
}
