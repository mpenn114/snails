/**
 * Mouth expression shapes, painted onto the front of the head: each shape is described by a
 * top and bottom curve across its width and projected onto the body surface.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { faceX } from './body-shape.js';
import { paint } from './body-util.js';

/** Mouth expressions. */
export const MOUTH_SHAPES = ['smile', 'grin', 'open', 'frown', 'wavy', 'grit'] as const;
/** A mouth expression name. */
export type MouthShape = (typeof MOUTH_SHAPES)[number];

/** Height of the mouth centre on the face. */
const MOUTH_Y = 0.445;

const INK = new THREE.Color(0x3a1626);
const MOUTH_IN = new THREE.Color(0x7a2038);
const TONGUE = new THREE.Color(0xff7c86);
const TEETH = new THREE.Color(0xfffaf0);

/** One filled band between two curves over `u` in -1..1, `half` metres wide each side. */
interface Band {
  half: number;
  top: (u: number) => number;
  bottom: (u: number) => number;
  colour: THREE.Color;
  lift: number;
}

function patch(b: Band, segs: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const index: number[] = [];
  const rows = 3;
  for (let i = 0; i <= segs; i++) {
    const u = (i / segs) * 2 - 1;
    const z = u * b.half;
    for (let j = 0; j <= rows; j++) {
      const y = MOUTH_Y + b.bottom(u) + (b.top(u) - b.bottom(u)) * (j / rows);
      pos.push(faceX(y, z) + b.lift, y, z);
    }
  }
  for (let i = 0; i < segs; i++)
    for (let j = 0; j < rows; j++) {
      const a = i * (rows + 1) + j;
      const c = a + rows + 1;
      index.push(a, a + 1, c, c, a + 1, c + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return paint(g, b.colour);
}

/** A round-ended stroke following `curve`. */
function stroke(half: number, curve: (u: number) => number, w = 0.015): Band {
  const t = (u: number): number => w * Math.sqrt(Math.max(0.04, 1 - u ** 6));
  return {
    half,
    top: (u) => curve(u) + t(u),
    bottom: (u) => curve(u) - t(u),
    colour: INK,
    lift: 0.008,
  };
}

const bowl = (u: number): number => Math.sqrt(Math.max(0, 1 - u * u));

/** The bands making up each shape. */
const SHAPES: Record<MouthShape, Band[]> = {
  smile: [stroke(0.165, (u) => 0.085 * u * u - 0.035, 0.019)],
  grin: [
    {
      half: 0.145,
      top: (u) => 0.032 * u * u + 0.012,
      bottom: (u) => 0.032 * u * u - 0.1 * bowl(u) + 0.006,
      colour: MOUTH_IN,
      lift: 0.007,
    },
    {
      half: 0.085,
      top: (u) => -0.052 + 0.016 * bowl(u),
      bottom: (u) => -0.052 - 0.03 * bowl(u),
      colour: TONGUE,
      lift: 0.01,
    },
    stroke(0.15, (u) => 0.032 * u * u + 0.012, 0.011),
  ],
  open: [
    {
      half: 0.075,
      top: (u) => 0.072 * bowl(u) - 0.012,
      bottom: (u) => -0.082 * bowl(u) - 0.012,
      colour: MOUTH_IN,
      lift: 0.008,
    },
    {
      half: 0.04,
      top: (u) => -0.058 + 0.014 * bowl(u),
      bottom: (u) => -0.058 - 0.022 * bowl(u),
      colour: TONGUE,
      lift: 0.011,
    },
  ],
  frown: [stroke(0.11, (u) => -0.05 * u * u + 0.0)],
  wavy: [stroke(0.13, (u) => 0.02 * Math.sin(u * 7) - 0.015)],
  grit: [
    {
      half: 0.12,
      top: (u) => 0.03 * (0.4 + 0.6 * bowl(u)),
      bottom: (u) => -0.055 * (0.4 + 0.6 * bowl(u)),
      colour: INK,
      lift: 0.007,
    },
    {
      half: 0.103,
      top: () => 0.014,
      bottom: () => -0.036,
      colour: TEETH,
      lift: 0.01,
    },
    stroke(0.103, () => -0.011, 0.004),
  ],
};

/** Builds one mouth shape at the given horizontal resolution. */
export function buildMouth(shape: MouthShape, segs = 16): THREE.BufferGeometry {
  const parts = SHAPES[shape].map((b, i) => patch({ ...b, lift: b.lift + i * 0.001 }, segs));
  const g = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!g) throw new Error('mouth merge failed');
  return g;
}
