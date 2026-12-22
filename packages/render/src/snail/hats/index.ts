/** Cosmetic hats: a typed list and a builder. Purely visual; no gameplay effect. */
import * as THREE from 'three';
import { chef, cowboy, crown, graduation, partyHat, pirate, topHat } from './classic.js';
import {
  acorn,
  beanie,
  flower,
  halo,
  headphones,
  propeller,
  propellerCap,
  trafficCone,
  viking,
  wizard,
} from './fun.js';
import { setDetail } from './kit.js';

/** Every hat id, in picker order. */
export const HAT_IDS = [
  'tophat',
  'party',
  'crown',
  'viking',
  'pirate',
  'chef',
  'beanie',
  'flower',
  'propeller',
  'wizard',
  'cowboy',
  'headphones',
  'cone',
  'graduation',
  'halo',
  'acorn',
] as const;

/** A hat id. */
export type HatId = (typeof HAT_IDS)[number];

/** Display names for pickers, same order as {@link HAT_IDS}. */
export const HAT_NAMES: Readonly<Record<HatId, string>> = {
  tophat: 'Top hat',
  party: 'Party hat',
  crown: 'Crown',
  viking: 'Viking helmet',
  pirate: 'Pirate tricorn',
  chef: 'Chef hat',
  beanie: 'Beanie',
  flower: 'Daisy',
  propeller: 'Propeller cap',
  wizard: 'Wizard hat',
  cowboy: 'Cowboy hat',
  headphones: 'Headphones',
  cone: 'Traffic cone',
  graduation: 'Graduation cap',
  halo: 'Halo',
  acorn: 'Acorn cap',
};

const BUILDERS: Record<HatId, () => THREE.BufferGeometry> = {
  tophat: topHat,
  party: partyHat,
  crown,
  viking,
  pirate,
  chef,
  beanie,
  flower,
  propeller: propellerCap,
  wizard,
  cowboy,
  headphones,
  cone: trafficCone,
  graduation,
  halo,
  acorn,
};

/** Geometry of a hat: a vertex-coloured mesh plus an optional spinning part. */
export interface HatModel {
  id: HatId;
  /** Uniform scale the hat is worn at (hats are drawn big so they read on a TV). */
  scale: number;
  body: THREE.BufferGeometry;
  /** Part spun about +Y, placed at `spinnerY`. */
  spinner?: THREE.BufferGeometry;
  spinnerY?: number;
  /** Floats and bobs above the head. */
  floats?: boolean;
}

/** Worn scale of each hat; anything wrapping the head itself is scaled less. */
const SCALES: Partial<Record<HatId, number>> = {
  headphones: 1.12,
  halo: 1.9,
  crown: 2.1,
  flower: 2,
  pirate: 2.15,
  propeller: 2.25,
  cone: 2.2,
  tophat: 2.2,
  party: 2.3,
  wizard: 2.2,
  cowboy: 2.05,
  chef: 2,
};
const DEFAULT_SCALE = 2.15;

/** Type guard for hat ids arriving from outside the renderer. */
export function isHatId(v: unknown): v is HatId {
  return typeof v === 'string' && (HAT_IDS as readonly string[]).includes(v);
}

/** Builds the geometry of a hat (the caller owns and disposes it). */
export function buildHat(id: HatId, lod: 0 | 1 = 0): HatModel {
  setDetail(lod);
  const model: HatModel = { id, scale: SCALES[id] ?? DEFAULT_SCALE, body: BUILDERS[id]() };
  if (id === 'propeller') Object.assign(model, { spinner: propeller(), spinnerY: 0.245 });
  if (id === 'halo') model.floats = true;
  setDetail(0);
  return model;
}

/** Deterministic default hat for a snail key: the same snail always wears the same hat. */
export function defaultHat(key: string): HatId {
  let h = 0x811c9dc5;
  for (const ch of key) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0;
  return HAT_IDS[(h >>> 7) % HAT_IDS.length] as HatId;
}
