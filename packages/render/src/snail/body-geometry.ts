import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BODY_LENGTH, BODY_TAIL_X, SKIN, bodyColour, bodySdf, bodyTopY } from './body-shape.js';
import { paint, tube, type Vec3 } from './body-util.js';
import { surfaceNets } from './surface-nets.js';
import { buildIris, buildLid, EYE_RADIUS } from './eyes.js';

export { BODY_LENGTH, BODY_TAIL_X, bodyHalfWidth, bodyTopY } from './body-shape.js';
export { EYE_RADIUS } from './eyes.js';

/** Level of detail of the body parts: 0 = full (display), 1 = cheap (mobile). */
export type BodyLod = 0 | 1;

/** Mesh resolution per LOD: surface-net cell (m), stalk sides/rings, eyeball segments. */
export const BODY_LOD_DETAIL: Readonly<
  Record<BodyLod, { cell: number; stalkSides: number; stalkRings: number; eyeSegs: number }>
> = {
  0: { cell: 0.044, stalkSides: 10, stalkRings: 8, eyeSegs: 18 },
  1: { cell: 0.095, stalkSides: 6, stalkRings: 5, eyeSegs: 9 },
};

/** Eye centre in stalk-local space (origin at the root), per side sign (+Z, -Z). */
export const EYE_OFFSETS: readonly (readonly [number, number, number])[] = [
  [0.17, 0.46, 0.2],
  [0.17, 0.46, -0.2],
];

/** Stalk root positions on the head (body space); index 0 is +Z, index 1 is -Z. */
export const STALK_ROOTS: readonly (readonly [number, number, number])[] = [
  [0.66, bodyTopY(0.66) - 0.14, 0.25],
  [0.66, bodyTopY(0.66) - 0.14, -0.25],
];
/** Angular radius of the resting eyelid: small, so eyes read from the side. */
const LID_OPEN_ANGLE = 0.82;
const EYE_COL = new THREE.Color(0xffffff);

/** Gracefully curved stalk path (stalk-local): rises, bows back, then leans out to the eye. */
function stalkPath(side: 0 | 1, rings: number): Vec3[] {
  const e = EYE_OFFSETS[side] as Vec3;
  return Array.from({ length: rings }, (_, k): Vec3 => {
    const t = k / (rings - 1);
    const bow = -0.05 * Math.sin(Math.PI * t);
    return [e[0] * t * t + bow, e[1] * (1 - (1 - t) ** 1.4), e[2] * (0.3 * t + 0.7 * t * t)];
  });
}

/** One eye stalk with its glossy white eyeball, origin at the stalk root. */
function buildStalk(side: 0 | 1, lod: BodyLod): THREE.BufferGeometry {
  const d = BODY_LOD_DETAIL[lod];
  const path = stalkPath(side, d.stalkRings);
  // Thick at the root, slim in the middle, a little flare under the eyeball.
  const radii = path.map((_, k) => {
    const t = k / (path.length - 1);
    return 0.082 - 0.036 * Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.5) + 0.012 * t ** 3;
  });
  const stalk = tube(path, radii, d.stalkSides, SKIN);
  const eye = new THREE.SphereGeometry(EYE_RADIUS, d.eyeSegs, Math.round(d.eyeSegs * 0.75));
  eye.translate(...(EYE_OFFSETS[side] as Vec3));
  eye.deleteAttribute('uv');
  const merged = mergeGeometries([stalk, paint(eye, EYE_COL)], false);
  stalk.dispose();
  eye.dispose();
  if (!merged) throw new Error('stalk merge failed');
  return merged;
}

/** The pieces of a snail body, built in body space (facing +X, sole on y = 0). */
export interface SnailBodyParts {
  /** Torso: tail, skirt, neck, round head, feelers and cheeks. */
  body: THREE.BufferGeometry;
  /** Eye stalk with eyeball for the +Z side and the -Z side, origin at the stalk root. */
  stalks: [THREE.BufferGeometry, THREE.BufferGeometry];
  /** Iris, pupil and highlights, origin at the eye centre (rotate to look). */
  pupil: THREE.BufferGeometry;
  /** Partial eyelid cap (pole up) for a mostly open eye, origin at the eye centre. */
  lid: THREE.BufferGeometry;
  /** Hemisphere eyelid used while the eye closes. */
  lidShut: THREE.BufferGeometry;
}

/** Meshes the body surface and paints it. */
function buildTorso(lod: BodyLod): THREE.BufferGeometry {
  const net = surfaceNets(bodySdf, {
    min: [BODY_TAIL_X - 0.08, -0.08, -0.62],
    max: [BODY_TAIL_X + BODY_LENGTH + 0.3, 1.0, 0.62],
    cell: BODY_LOD_DETAIL[lod].cell,
  });
  const colours: number[] = [];
  for (let i = 0; i < net.positions.length; i += 3) {
    const p = net.positions.slice(i, i + 3) as Vec3;
    const n = net.normals.slice(i, i + 3) as Vec3;
    colours.push(...bodyColour(p, n).toArray());
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(net.positions, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(net.normals, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  g.setIndex(net.index);
  return g;
}

/** Builds the body, both eye stalks, the iris and the eyelid for a level of detail. */
export function buildSnailBody(lod: BodyLod = 0): SnailBodyParts {
  return {
    body: buildTorso(lod),
    stalks: [buildStalk(0, lod), buildStalk(1, lod)],
    pupil: buildIris(BODY_LOD_DETAIL[lod].eyeSegs),
    lid: buildLid(BODY_LOD_DETAIL[lod].eyeSegs, LID_OPEN_ANGLE),
    lidShut: buildLid(BODY_LOD_DETAIL[lod].eyeSegs),
  };
}

/** Shell height in metres (normalised shell height is 1). */
export const SHELL_SCALE = 1.34;
/** X of the shell bounding-box centre on the back. */
const SHELL_CENTRE_X = -0.34;
/** How deep the shell's lowest point sinks into the back, in metres. */
const SHELL_SINK = 0.3;

/**
 * Where the shell sits on the body: scale and mesh position placing the bounding box `box` of
 * the (aperture-at-origin) shell geometry snugly on the back, tucked a little into the body.
 */
export function shellSeat(box: THREE.Box3): {
  scale: number;
  position: [number, number, number];
} {
  const cx = (box.min.x + box.max.x) / 2;
  const x = SHELL_CENTRE_X;
  return {
    scale: SHELL_SCALE,
    position: [
      x - cx * SHELL_SCALE,
      bodyTopY(x) - SHELL_SINK - box.min.y * SHELL_SCALE,
      -((box.min.z + box.max.z) / 2) * SHELL_SCALE,
    ],
  };
}
