/** What grows where: hero prop kinds and the composed vignettes each map style uses. */
import type { TerrainStyle } from '@snails/core';
import type * as THREE from 'three';
import * as flora from './models-flora.js';
import * as junk from './models-junk.js';
import * as wild from './models-wild.js';

/** One code-built scenery kind. */
export interface DressKind {
  build: () => THREE.BufferGeometry;
  /** Ground radius (m) at scale 1, for spacing. */
  radius: number;
  /** Height (m) at scale 1; tall pieces keep away from snails and fade when they hide one. */
  height: number;
  /** Sway (m) in the wind; 0 for rigid things. */
  sway?: number;
  /** Lies along the ground slope instead of standing upright. */
  flat?: boolean;
  glow?: number;
}

/** Every dressing kind by name. */
export const DRESS_KINDS = {
  shroomRed: { build: () => flora.mushroom(0xb94a35, 0xfff2d8), radius: 0.8, height: 1.25 },
  shroomTan: { build: () => flora.mushroom(0xc99a5c, 0xf6e8c4), radius: 0.8, height: 1.25 },
  daisy: { build: () => flora.daisy(), radius: 0.45, height: 1.05, sway: 0.05 },
  daisyPink: {
    build: () => flora.daisy(0xffc4d8, 0xffd23a),
    radius: 0.45,
    height: 1.05,
    sway: 0.05,
  },
  buttercup: {
    build: () => flora.daisy(0xffd93a, 0xe08a1e),
    radius: 0.45,
    height: 1.05,
    sway: 0.05,
  },
  dandelion: { build: flora.dandelion, radius: 0.5, height: 1.8, sway: 0.045 },
  leafGold: {
    build: () => flora.fallenLeaf(0xe0a235, 0x9c6a24),
    radius: 0.6,
    height: 0.2,
    flat: true,
  },
  leafRust: {
    build: () => flora.fallenLeaf(0xbe6232, 0x7a3a20),
    radius: 0.6,
    height: 0.2,
    flat: true,
  },
  pot: { build: () => junk.flowerpot(), radius: 0.9, height: 1.4 },
  brokenPot: { build: () => junk.flowerpot(true), radius: 1.4, height: 1.35 },
  gnome: { build: junk.gnome, radius: 0.7, height: 2.5 },
  can: { build: junk.wateringCan, radius: 1.1, height: 1.6 },
  trowel: { build: junk.trowel, radius: 0.5, height: 1.8 },
  label: { build: junk.plantLabel, radius: 0.45, height: 1.25 },
  cap: { build: () => junk.bottleCap(), radius: 0.5, height: 0.25, flat: true },
  capGreen: { build: () => junk.bottleCap(0x4ea35c), radius: 0.5, height: 0.25, flat: true },
  fence: { build: junk.fence, radius: 1.0, height: 1.55 },
  pebbles: { build: () => junk.pebbles(0xd9cdb8, 0xa89a8c), radius: 0.6, height: 0.3, flat: true },
  succulent: { build: wild.succulent, radius: 0.75, height: 0.6 },
  cactus: { build: wild.cactus, radius: 0.65, height: 1.35 },
  twig: { build: wild.dryTwig, radius: 0.85, height: 0.85, flat: true },
  crystalAqua: {
    build: () => wild.crystals(0x3fb8c4, 0x9af0e6),
    radius: 0.55,
    height: 1.7,
    glow: 0.55,
  },
  crystalViolet: {
    build: () => wild.crystals(0x8a63d8, 0xc9a8ff),
    radius: 0.55,
    height: 1.7,
    glow: 0.55,
  },
  shroomGlow: {
    build: () => flora.mushroom(0x3fd0c0, 0xe6fff6, 0x9ff5df),
    radius: 0.8,
    height: 1.25,
    glow: 0.6,
  },
} satisfies Record<string, DressKind>;

/** Name of a dressing kind. */
export type DressName = keyof typeof DRESS_KINDS;

/** One member of a vignette: kind, offset (m) from its centre and scale. */
export type Member = readonly [kind: DressName, dx: number, dz: number, scale: number];

/** A hand-composed cluster: the first member is the focal point. */
export type Vignette = readonly Member[];

const GROVE: Vignette = [
  ['shroomRed', 0, 0, 1.35],
  ['shroomRed', 1.15, 0.5, 0.75],
  ['shroomTan', -0.9, 0.7, 0.55],
  ['leafRust', 0.4, 1.4, 0.8],
  ['pebbles', -1.1, -0.5, 0.8],
];
const TAN_GROVE: Vignette = [
  ['shroomTan', 0, 0, 1.1],
  ['shroomTan', -0.85, 0.45, 0.6],
  ['leafGold', 0.9, 0.7, 0.9],
  ['daisy', 1.0, -0.6, 0.8],
];
const MEADOW: Vignette = [
  ['daisy', 0, 0, 1.2],
  ['daisy', 0.8, 0.35, 0.85],
  ['daisyPink', -0.7, 0.5, 0.95],
  ['buttercup', 0.25, 0.95, 0.7],
  ['buttercup', -0.5, -0.65, 0.8],
];
const CLOCKS: Vignette = [
  ['dandelion', 0, 0, 1.15],
  ['dandelion', 0.75, 0.55, 0.8],
  ['buttercup', -0.7, 0.3, 0.75],
  ['pebbles', 0.3, -0.9, 0.7],
];
const POTTING: Vignette = [
  ['brokenPot', 0, 0, 1],
  ['trowel', -1.6, 0.6, 1],
  ['label', 0.4, 1.8, 0.9],
  ['daisy', -0.9, -1.2, 0.85],
];
const POTS: Vignette = [
  ['pot', 0, 0, 1.15],
  ['pot', 1.55, 0.45, 0.7],
  ['daisyPink', 0, 0, 1.55],
  ['label', -1.2, 0.8, 0.8],
  ['leafGold', 0.7, 1.4, 0.7],
];
const GNOME: Vignette = [
  ['gnome', 0, 0, 1],
  ['can', -2.0, -0.2, 0.9],
  ['shroomRed', 1.2, -0.4, 0.55],
  ['daisy', 0.9, 0.9, 0.7],
];
const FENCE: Vignette = [
  ['fence', 0, 0, 1],
  ['fence', 1.95, 0, 1],
  ['daisy', -1.2, 0.6, 0.9],
  ['buttercup', 0.8, 0.7, 0.8],
];
const LITTER: Vignette = [
  ['cap', 0, 0, 1.1],
  ['pebbles', 0.9, 0.3, 0.8],
  ['leafGold', -0.7, 0.8, 1],
  ['capGreen', -0.5, -0.8, 0.8],
];
const DESERT: Vignette = [
  ['cactus', 0, 0, 1.3],
  ['succulent', 1.1, 0.4, 0.85],
  ['succulent', -0.8, 0.8, 0.6],
  ['pebbles', 0.3, -1.0, 1],
];
const ROSETTES: Vignette = [
  ['succulent', 0, 0, 1.2],
  ['succulent', 1.1, 0.5, 0.7],
  ['twig', -1.2, 0.2, 1],
  ['cactus', -0.3, -0.9, 0.6],
];
const DRY: Vignette = [
  ['twig', 0, 0, 1.2],
  ['pebbles', 0.8, 0.8, 1],
  ['leafRust', -0.9, 0.7, 0.9],
];
const GLOW: Vignette = [
  ['shroomGlow', 0, 0, 1.3],
  ['shroomGlow', 1.05, 0.45, 0.7],
  ['shroomGlow', -0.85, 0.6, 0.5],
  ['crystalAqua', -0.9, -0.7, 0.7],
];
const GEODE: Vignette = [
  ['crystalViolet', 0, 0, 1.2],
  ['crystalAqua', 0.9, 0.5, 0.7],
  ['pebbles', -0.8, 0.5, 0.9],
];

/** Vignettes (cycled in order, so early entries appear even on small tiers) and loose litter. */
export interface Dressing {
  vignettes: readonly Vignette[];
  litter: readonly DressName[];
}

/** Themed dressing per map style. */
export const DRESSING: Readonly<Record<TerrainStyle, Dressing>> = {
  island: {
    vignettes: [GROVE, POTTING, MEADOW, GNOME, CLOCKS, FENCE, TAN_GROVE, MEADOW, POTS, LITTER],
    litter: ['pebbles', 'leafGold', 'leafRust', 'daisy', 'cap'],
  },
  archipelago: {
    vignettes: [POTS, MEADOW, LITTER, FENCE, GROVE, CLOCKS, POTTING, LITTER],
    litter: ['pebbles', 'cap', 'capGreen', 'leafGold', 'buttercup'],
  },
  highlands: {
    vignettes: [FENCE, CLOCKS, GROVE, MEADOW, TAN_GROVE, GNOME, CLOCKS, DRY],
    litter: ['pebbles', 'pebbles', 'daisy', 'buttercup', 'leafGold'],
  },
  caverns: {
    vignettes: [GLOW, GEODE, GLOW, GROVE, GEODE, POTTING, GLOW, TAN_GROVE],
    litter: ['pebbles', 'shroomGlow', 'crystalViolet', 'leafRust'],
  },
  canyon: {
    vignettes: [DESERT, ROSETTES, DRY, POTTING, DESERT, LITTER, ROSETTES, DRY],
    litter: ['pebbles', 'twig', 'succulent', 'leafRust', 'pebbles'],
  },
};
