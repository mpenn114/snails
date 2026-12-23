/**
 * Art direction constants (see docs/art-direction.md, the source of truth).
 * Colours are 24-bit `0xRRGGBB` numbers. Keep this file and the doc in sync.
 */

/** Named palette colours grouped by role. */
export const PALETTE = {
  skyTop: 0x2a78dc,
  skyMid: 0x6ab8f4,
  skyHorizon: 0xfff0d2,
  haze: 0xcfeafa,
  sunLight: 0xfff0d4,
  hemiSky: 0xc6e0ff,
  hemiGround: 0x9c8c78,
  grassTop: 0x689c39,
  grassEdge: 0x3d7634,
  soil: 0x96603f,
  deepSoil: 0x5a3a44,
  clay: 0xb9694a,
  sand: 0xe6cd8c,
  rock: 0xaf8068,
  rockAlt: 0xd3ab80,
  scorch: 0x2a201e,
  waterShallow: 0x48d2c2,
  waterDeep: 0x1b5a86,
  waterFoam: 0xf6fffc,
  snailSkin: 0xffc43d,
  snailBack: 0xf09a1a,
  snailRim: 0xfff0bd,
  snailBlush: 0xff5f6e,
  uiInk: 0x2b2438,
  uiPaper: 0xfff6e4,
  uiAccent: 0xff8a3d,
} as const;

/** Names of palette entries. */
export type PaletteName = keyof typeof PALETTE;

/** Palette entries that make up terrain (team colours must stay away from these). */
export const TERRAIN_COLOR_NAMES: readonly PaletteName[] = [
  'grassTop',
  'grassEdge',
  'soil',
  'deepSoil',
  'clay',
  'sand',
  'rock',
  'rockAlt',
  'scorch',
];

/** Terrain colours a map style overrides (keys match the terrain material's palette). */
export interface TerrainTheme {
  grass: number;
  grassEdge: number;
  soil: number;
  deepSoil: number;
  clay: number;
  sand: number;
  rock: number;
  rockAlt: number;
}

/** Ground colours per map style; `island` is the default {@link PALETTE} look. */
export const TERRAIN_THEMES: Readonly<
  Record<'island' | 'archipelago' | 'highlands' | 'caverns' | 'canyon', Partial<TerrainTheme>>
> = {
  island: {},
  archipelago: { grass: 0x74a93c, sand: 0xf1dca0, rock: 0x9c7f78, rockAlt: 0xcdae8c },
  highlands: {
    grass: 0x628f43,
    grassEdge: 0x3b6b3b,
    soil: 0x85604a,
    rock: 0x7f7d92,
    rockAlt: 0xaaa3a6,
  },
  caverns: {
    grass: 0x528a58,
    grassEdge: 0x30664e,
    soil: 0x6e4e5c,
    deepSoil: 0x3c2e4e,
    clay: 0x8d5a78,
    rock: 0x695e86,
    rockAlt: 0x8f7fa0,
    sand: 0xc9b69a,
  },
  canyon: {
    grass: 0x90924a,
    grassEdge: 0x65733b,
    soil: 0xa8603c,
    deepSoil: 0x6b3438,
    clay: 0xc96b45,
    sand: 0xedc384,
    rock: 0xb4603f,
    rockAlt: 0xdc9a63,
  },
};

/**
 * The 8 team shell colours, index = team slot. Ordered so that a match with fewer teams takes the
 * most distinct ones: the first six stay far apart in every pairing, also for colour-blind players,
 * and none merges with the orange snail body.
 */
export const TEAM_COLORS: readonly number[] = [
  0x1a46c8, // 0 cobalt blue
  0xeeee00, // 1 lemon yellow
  0xf6f4fa, // 2 pearl white
  0xe5283f, // 3 cherry red
  0x660044, // 4 deep plum
  0x3399cc, // 5 sky blue
  0xb07cff, // 6 lilac
  0x8ff0c0, // 7 mint
];

/** Team colour names, same order as {@link TEAM_COLORS}. */
export const TEAM_COLOR_NAMES: readonly string[] = [
  'cobalt',
  'lemon',
  'pearl',
  'cherry',
  'plum',
  'sky',
  'lilac',
  'mint',
];

/** Sun and sky light parameters. Angles in degrees, intensities in three.js units. */
export const LIGHTING = {
  sunColor: PALETTE.sunLight,
  sunIntensity: 2.8,
  /** Degrees above the horizon. */
  sunElevationDeg: 44,
  /** Degrees clockwise from +Z towards +X. */
  sunAzimuthDeg: 235,
  hemiSkyColor: PALETTE.hemiSky,
  hemiGroundColor: PALETTE.hemiGround,
  hemiIntensity: 1.8,
  exposure: 1.0,
  /** Tone mapper name; maps to THREE.NeutralToneMapping (keeps saturated colours). */
  toneMapping: 'neutral',
  /** Fog start as a fraction of the camera far plane. */
  fogStartFraction: 0.2,
  /** Fog end as a fraction of the camera far plane. */
  fogEndFraction: 0.85,
  fogColor: PALETTE.haze,
} as const;

/** Shadow softness (PCF radius in shadow-map texels) and map size per quality tier. */
export const SHADOW_SOFTNESS = {
  high: { radius: 3, mapSize: 2048 },
  medium: { radius: 2, mapSize: 1024 },
  low: { radius: 1, mapSize: 512 },
  mobile: { radius: 0, mapSize: 0 },
} as const;

/** Toon shading: 3 light bands, lit-fraction thresholds (high to low) and band brightness. */
export const TOON = {
  bands: 3,
  thresholds: [0.65, 0.3] as readonly number[],
  levels: [1.0, 0.78, 0.58] as readonly number[],
} as const;

/** Triangle budgets per object class (per instance, at LOD0). */
export const TRIANGLE_BUDGETS = {
  snail: 12000,
  shell: 2400,
  prop: 200,
  /** Code-built hero scenery (few instances each). */
  hero: 2500,
  tuft: 60,
  projectile: 120,
  particle: 40,
} as const;

/** Shell height as a fraction of total snail height. */
export const SHELL_HEIGHT_FRACTION = 0.6;

/** HUD style: type scale in CSS px at 1x, corner radius and outline width. */
export const HUD = {
  typeScale: [12, 14, 18, 24, 32, 48] as readonly number[],
  cornerRadius: 12,
  outlineWidth: 2,
} as const;

/** A 24-bit colour as a lower-case CSS `#rrggbb` string. */
export function hexToCss(hex: number): string {
  return `#${(hex & 0xffffff).toString(16).padStart(6, '0')}`;
}

/** Splits a 24-bit colour into 0..255 channels. */
export function hexToRgb(hex: number): [number, number, number] {
  return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
}

function srgbToLinear(c: number): number {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

function linearRgb(hex: number): [number, number, number] {
  const [r, g, b] = hexToRgb(hex);
  return [srgbToLinear(r), srgbToLinear(g), srgbToLinear(b)];
}

/** Converts a colour to CIE Lab (D65). */
export function hexToLab(hex: number): [number, number, number] {
  const [r, g, b] = linearRgb(hex);
  const x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047;
  const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
  const f = (t: number): number => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}

/** Perceptual distance (CIE76 delta E) between two colours. */
export function colorDistance(a: number, b: number): number {
  const la = hexToLab(a);
  const lb = hexToLab(b);
  return Math.hypot(la[0] - lb[0], la[1] - lb[1], la[2] - lb[2]);
}

/** Colour-vision deficiency kinds simulated by {@link simulateCvd}. */
export type CvdKind = 'protan' | 'deutan';

const CVD_MATRIX: Record<CvdKind, readonly number[]> = {
  protan: [
    0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998,
  ],
  deutan: [
    0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881,
  ],
};

/** Simulates a colour-vision deficiency (Machado 2009, severity 1.0, linear RGB). */
export function simulateCvd(hex: number, kind: CvdKind): number {
  const m = CVD_MATRIX[kind];
  const [r, g, b] = linearRgb(hex);
  let out = 0;
  for (let row = 0; row < 3; row++) {
    const v = Math.min(
      1,
      Math.max(0, (m[row * 3] ?? 0) * r + (m[row * 3 + 1] ?? 0) * g + (m[row * 3 + 2] ?? 0) * b),
    );
    const s = v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055;
    out = (out << 8) | Math.round(s * 255);
  }
  return out;
}

/**
 * Warm-sun / cool-fill balance, snail body finish and contact shadow (task 5 of issue #22).
 * Multipliers apply on top of {@link LIGHTING}; the cool fill is a shadowless directional light
 * from the side opposite the sun that doubles as a rim light on snail silhouettes.
 */
export const LOOK = {
  /** Scale on the sun intensity (higher contrast against the fill). */
  sunScale: 1.05,
  /** Scale on the hemisphere ambient. */
  hemiScale: 0.85,
  /** Cool sky-blue tint of the fill/rim light. */
  fillColor: 0x9a9cff,
  fillIntensity: 0.65,
  /** Wet-skin sheen colour (sky bounce) and strength per tier row. */
  skinSheenColor: 0xfff4dc,
  /** Contact shadow under each snail: colour, centre opacity. */
  contactColor: 0x1e1644,
  contactOpacity: 0.55,
} as const;
