import * as THREE from 'three';
import { buildRadishGeometry } from './radish-model.js';
import { PALETTE } from '../style/palette.js';
import { buildMissileGeometry } from './missile-geometry.js';
import {
  buildAcidGeometry,
  buildConkerGeometry,
  buildEggGeometry,
  buildLampGeometry,
  buildLettuceGeometry,
  buildPodGeometry,
  buildSlugGeometry,
  buildWhirlGeometry,
} from './gadget-geometry.js';
import { buildPebbleGeometry, pebbleJitter, TRAIL_COLOUR } from './pebble-geometry.js';

/** Slime green of the rope's leading blob and its trail (matches the goo and the strand). */
const SLIME_COLOUR = 0x9bdc3c;

/** Visual family of a projectile; chosen from the weapon id, the sim knows nothing of it. */
export type ProjectileLook =
  | 'pebble'
  | 'roller'
  | 'drill'
  | 'missile'
  | 'strand'
  | 'conker'
  | 'egg'
  | 'lettuce'
  | 'frost'
  | 'pod'
  | 'acid'
  | 'whirl'
  | 'lamp'
  | 'slug'
  | 'radish';

/** Weapons with their own look; every other weapon uses the pebble. */
const LOOKS: Readonly<Record<string, ProjectileLook>> = {
  'base:pebble-roller': 'roller',
  'base:shell-drill': 'drill',
  'base:radula-missile': 'missile',
  'base:slime-rope': 'strand',
  'base:conker-splitter': 'conker',
  'base:conker': 'conker',
  'base:egg-timer': 'egg',
  'base:lettuce-wall': 'lettuce',
  'base:frost-lettuce': 'frost',
  'base:seed-pod-mine': 'pod',
  'base:acid-rain': 'acid',
  'base:dew-whirl': 'whirl',
  'base:salt-lamp': 'lamp',
  'base:swap-slug': 'slug',
  'base:boom-radish': 'radish',
};

/** Look for a weapon id (the plain pebble when it has none of its own). */
export function lookFor(weaponId: string): ProjectileLook {
  return LOOKS[weaponId] ?? 'pebble';
}

/** Size multiplier of a look relative to the projectile radius (the roller is a big stone). */
export const LOOK_SCALE: Readonly<Record<ProjectileLook, number>> = {
  pebble: 1.9,
  roller: 2.4,
  drill: 2.6,
  missile: 1.9,
  strand: 1.6,
  conker: 2.2,
  egg: 2.6,
  lettuce: 2.6,
  frost: 2.6,
  pod: 2.4,
  acid: 2.2,
  whirl: 2.4,
  lamp: 2.4,
  slug: 2.4,
  radish: 2.4,
};

/** Spin rate in rad/s about the flight axis (the drill bit turns fast, the stone tumbles). */
export const LOOK_SPIN: Readonly<Record<ProjectileLook, number>> = {
  pebble: 7,
  roller: 5,
  drill: 28,
  missile: 0,
  strand: 0,
  conker: 9,
  egg: 6,
  lettuce: 4,
  frost: 5,
  pod: 6,
  acid: 5,
  whirl: 22,
  lamp: 4,
  slug: 0,
  radish: 4,
};

/** Trail colour of a look: paper smoke for stones, soil dust for the drill. */
export const LOOK_TRAIL: Readonly<Record<ProjectileLook, number>> = {
  pebble: TRAIL_COLOUR,
  roller: TRAIL_COLOUR,
  drill: PALETTE.soil,
  missile: TRAIL_COLOUR,
  strand: SLIME_COLOUR,
  conker: 0x8a5a2b,
  egg: PALETTE.uiPaper,
  lettuce: 0x7fd04a,
  frost: 0xbfeaff,
  pod: 0x9a7a3c,
  acid: 0xa6e53a,
  whirl: 0x9fe0ff,
  lamp: 0xffb3a0,
  slug: SLIME_COLOUR,
  radish: 0x4fae3a,
};

const BUILDERS: Partial<Record<ProjectileLook, () => THREE.BufferGeometry>> = {
  roller: buildRollerGeometry,
  drill: buildDrillGeometry,
  missile: buildMissileGeometry,
  strand: buildStrandGeometry,
  conker: buildConkerGeometry,
  egg: buildEggGeometry,
  lettuce: () => buildLettuceGeometry(0x6cc23a, 0xb8f07a),
  frost: () => buildLettuceGeometry(0x8fd4f0, 0xeafcff),
  pod: buildPodGeometry,
  acid: buildAcidGeometry,
  whirl: buildWhirlGeometry,
  lamp: buildLampGeometry,
  slug: buildSlugGeometry,
  radish: buildRadishGeometry,
};

function paint(geo: THREE.BufferGeometry, pick: (face: number, ny: number) => THREE.Color): void {
  const n = geo.getAttribute('normal') as THREE.BufferAttribute;
  const count = n.count;
  const colours = new Float32Array(count * 3);
  for (let f = 0; f < count; f += 3) {
    const c = pick(f / 3, n.getY(f));
    for (let v = 0; v < 3; v++) c.toArray(colours, (f + v) * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colours, 3));
}

/**
 * Heavy round stone: a jittered subdivided icosahedron (80 triangles) in rock grey with
 * `uiPaper` highlights on top and `uiInk` shadow facets below.
 */
export function buildRollerGeometry(): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1, 1);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const j = pebbleJitter(pos.getX(i), pos.getY(i), pos.getZ(i), 0.08);
    pos.setXYZ(i, pos.getX(i) * j, pos.getY(i) * j, pos.getZ(i) * j);
  }
  geo.computeVertexNormals();
  const rock = new THREE.Color(PALETTE.rock);
  const paper = new THREE.Color(PALETTE.uiPaper);
  const ink = new THREE.Color(PALETTE.uiInk);
  paint(geo, (face, ny) => (ny > 0.55 ? paper : ny < -0.5 ? ink : face % 3 === 0 ? ink : rock));
  return geo;
}

/** Number of lengthwise flutes (sides) of the drill bit. */
const DRILL_FLUTES = 6;
/** Total twist of the flutes from base to tip, radians. */
const DRILL_TWIST = Math.PI * 1.2;

/**
 * Spinning drill bit: a six-sided cone pointing along +Z with its flutes twisted into a spiral,
 * alternating `uiAccent` and `uiPaper` faces. 24 triangles. The layer spins it about +Z.
 */
export function buildDrillGeometry(): THREE.BufferGeometry {
  const geo = new THREE.ConeGeometry(0.6, 2, DRILL_FLUTES, 4, true);
  geo.rotateX(Math.PI / 2);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const a = ((1 - pos.getZ(i)) / 2) * DRILL_TWIST;
    pos.setXY(i, x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a));
  }
  const flat = geo.toNonIndexed();
  geo.dispose();
  flat.computeVertexNormals();
  const accent = new THREE.Color(PALETTE.uiAccent);
  const paper = new THREE.Color(PALETTE.uiPaper);
  paint(flat, (face) => (Math.floor(face / 2) % 2 === 0 ? accent : paper));
  return flat;
}

/** Sticky slime blob: a small jittered icosahedron in slime green (20 triangles). */
export function buildStrandGeometry(): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1, 0);
  const slime = new THREE.Color(SLIME_COLOUR);
  const paper = new THREE.Color(PALETTE.uiPaper);
  paint(geo, (_face, ny) => (ny > 0.5 ? paper : slime));
  return geo;
}

/** Builds the geometry of one look. */
export function buildLookGeometry(look: ProjectileLook): THREE.BufferGeometry {
  return (BUILDERS[look] ?? buildPebbleGeometry)();
}
