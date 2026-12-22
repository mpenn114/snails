import type { SdfGrid } from '@snails/core';
import { LIGHTING, LOOK, PALETTE } from '../style/palette.js';

/** Time-of-day looks. Purely cosmetic: the simulation never sees them. */
export const MOOD_NAMES = ['morning', 'noon', 'golden', 'dusk'] as const;

/** One of {@link MOOD_NAMES}. */
export type MoodName = (typeof MOOD_NAMES)[number];

/** Art direction of one time of day. Colours are `0xRRGGBB`, angles in degrees. */
export interface Mood {
  name: MoodName;
  skyTop: number;
  skyMid: number;
  /** Warm band low on the sun side. */
  skyWarm: number;
  /** Horizon and distance fog colour. */
  haze: number;
  sunColor: number;
  sunIntensity: number;
  sunElevationDeg: number;
  sunAzimuthDeg: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  fillColor: number;
  fillIntensity: number;
  /** How dark cast shadows get (1 = no sun light at all in shadow). */
  shadowIntensity: number;
  cloudLit: number;
  cloudShade: number;
  /** Distant garden silhouettes on the horizon. */
  silhouette: number;
  waterShallow: number;
  waterDeep: number;
  /** Star brightness in the upper sky (0..1). */
  stars: number;
  fireflies: boolean;
}

const NOON: Mood = {
  name: 'noon',
  skyTop: PALETTE.skyTop,
  skyMid: PALETTE.skyMid,
  skyWarm: PALETTE.skyHorizon,
  haze: PALETTE.haze,
  sunColor: LIGHTING.sunColor,
  sunIntensity: LIGHTING.sunIntensity,
  sunElevationDeg: LIGHTING.sunElevationDeg,
  sunAzimuthDeg: LIGHTING.sunAzimuthDeg,
  hemiSky: LIGHTING.hemiSkyColor,
  hemiGround: LIGHTING.hemiGroundColor,
  hemiIntensity: LIGHTING.hemiIntensity,
  fillColor: LOOK.fillColor,
  fillIntensity: LOOK.fillIntensity,
  shadowIntensity: 0.8,
  cloudLit: 0xffffff,
  cloudShade: 0xa9c4f0,
  silhouette: 0x3f8f8a,
  waterShallow: PALETTE.waterShallow,
  waterDeep: PALETTE.waterDeep,
  stars: 0,
  fireflies: false,
};

/** All art-directed moods by name. */
export const MOODS: Readonly<Record<MoodName, Mood>> = {
  noon: NOON,
  morning: {
    ...NOON,
    name: 'morning',
    skyTop: 0x4282e0,
    skyMid: 0x8cc6f6,
    skyWarm: 0xffc9b4,
    haze: 0xffe3d6,
    sunColor: 0xffdcb4,
    sunElevationDeg: 30,
    sunAzimuthDeg: 215,
    hemiSky: 0xd4dcff,
    hemiGround: 0x9a8280,
    cloudLit: 0xfff4ec,
    cloudShade: 0xc3b4e8,
    silhouette: 0x3c7088,
    waterShallow: 0x5cdcd2,
    waterDeep: 0x255f8c,
  },
  golden: {
    ...NOON,
    name: 'golden',
    skyTop: 0x4560c0,
    skyMid: 0x9c9ce4,
    skyWarm: 0xff9a50,
    haze: 0xffcf9c,
    sunColor: 0xffb45c,
    sunIntensity: 2.8,
    sunElevationDeg: 20,
    sunAzimuthDeg: 235,
    hemiSky: 0xc4b8ff,
    hemiGround: 0x9c6c50,
    hemiIntensity: 1.45,
    fillColor: 0x8a80ff,
    fillIntensity: 0.8,
    cloudLit: 0xffdca6,
    cloudShade: 0xb487cc,
    silhouette: 0x8a5478,
    waterShallow: 0x4cc8c0,
    waterDeep: 0x29497c,
  },
  dusk: {
    ...NOON,
    name: 'dusk',
    skyTop: 0x232878,
    skyMid: 0x5c55b4,
    skyWarm: 0xff8862,
    haze: 0xc88ab4,
    sunColor: 0xff9c84,
    sunIntensity: 2.6,
    sunElevationDeg: 16,
    sunAzimuthDeg: 250,
    hemiSky: 0x98a8ff,
    hemiGround: 0x6a5488,
    hemiIntensity: 2.7,
    fillColor: 0x6f8cff,
    fillIntensity: 1.3,
    shadowIntensity: 0.65,
    cloudLit: 0xf4a4b4,
    cloudShade: 0x5c50a0,
    silhouette: 0x2c2a68,
    waterShallow: 0x3cb0c4,
    waterDeep: 0x1c3484,
    stars: 1,
    fireflies: true,
  },
};

/** Per-mood lift for phones: no bloom, small screen, often outdoors in daylight. */
const PHONE_LIFT: Partial<Record<MoodName, { light: number; shadow: number; water: number }>> = {
  golden: { light: 1.4, shadow: 0.55, water: 0x2f6c9c },
  dusk: { light: 1.85, shadow: 0.35, water: 0x3565b0 },
};

/** The mood as lit on the phone tier: dim times of day are brightened so they stay readable. */
export function phoneMood(mood: Mood): Mood {
  const lift = PHONE_LIFT[mood.name];
  if (!lift) return mood;
  return {
    ...mood,
    sunIntensity: mood.sunIntensity * lift.light,
    hemiIntensity: mood.hemiIntensity * lift.light,
    fillIntensity: mood.fillIntensity * lift.light,
    shadowIntensity: Math.min(mood.shadowIntensity, lift.shadow),
    waterDeep: lift.water,
    sunElevationDeg: Math.max(mood.sunElevationDeg, 32),
  };
}

/** Share of matches per mood (noon and morning dominate). */
const WEIGHTS: readonly (readonly [MoodName, number])[] = [
  ['noon', 0.38],
  ['morning', 0.32],
  ['golden', 0.2],
  ['dusk', 0.1],
];

/** The mood of a seed: a pure function with noon and morning the most common. */
export function moodForSeed(seed: number): MoodName {
  // Integer hash so neighbouring seeds spread out.
  let h = seed >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  let r = ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  for (const [name, w] of WEIGHTS) {
    if (r < w) return name;
    r -= w;
  }
  return 'noon';
}

/**
 * A number identifying the match's map (the client never receives the seed itself, but the start
 * terrain is a pure function of it, so every screen derives the same value).
 */
export function moodSeedFromGrid(grid: SdfGrid): number {
  let h = 2166136261;
  const data = grid.data;
  const stride = Math.max(1, Math.floor(data.length / 4096));
  for (let i = 0; i < data.length; i += stride) {
    h = Math.imul(h ^ (Math.round((data[i] as number) * 64) & 0xffff), 16777619);
  }
  return h >>> 0;
}

/** The mood named by `value` (e.g. a URL parameter), or undefined. */
export function parseMood(value: string | null | undefined): MoodName | undefined {
  return MOOD_NAMES.find((m) => m === value);
}
