import type { ShellMaterialKind } from '../research/shell-look.js';

/** Seconds a material change takes to sweep the shell from apex outward. */
export const TIER_TRANSITION_S = 0.8;

/** Tier id of the plain team shell (no research material). */
export const TIER_PLAIN = -1;

const TIER_OF: Record<ShellMaterialKind, number> = { chalky: 0, calcified: 1, iron: 2, crystal: 3 };

/** Shader tier id of a research material (0 chalky .. 3 crystal; {@link TIER_PLAIN} for none). */
export function tierOfKind(kind: ShellMaterialKind | null | undefined): number {
  return kind ? TIER_OF[kind] : TIER_PLAIN;
}

/** Live tier uniforms of a shell material (written each frame, no recompile). */
export interface TierUniforms {
  /** Tier being dissolved out. */
  from: { value: number };
  /** Tier being revealed (the current tier once progress is 1). */
  to: { value: number };
  /** Sweep progress 0..1 (1 = transition finished). */
  progress: { value: number };
}

/** Fresh uniforms settled on `tier`. */
export function makeTierUniforms(tier: number): TierUniforms {
  return { from: { value: tier }, to: { value: tier }, progress: { value: 1 } };
}

/**
 * Starts a transition to `tier`: the previous target becomes the old look (a running sweep is
 * cut short and restarts from the apex). A no-op when `tier` is already the target.
 */
export function beginTierTransition(u: TierUniforms, tier: number): void {
  if (u.to.value === tier) return;
  u.from.value = u.to.value;
  u.to.value = tier;
  u.progress.value = 0;
}

/** Advances the sweep by `dt` seconds; returns true while it is still running. */
export function advanceTierTransition(u: TierUniforms, dt: number): boolean {
  if (u.progress.value >= 1) return false;
  u.progress.value = Math.min(1, u.progress.value + Math.max(0, dt) / TIER_TRANSITION_S);
  return u.progress.value < 1;
}

/** GLSL of the apex-outward dissolve between two tier looks. */
const TIER_SWEEP = /* glsl */ `
// Sweeps apex outward: spirals below the front show the new tier, with a bright dissolve edge.
vec3 tierApply(vec3 col, vec2 su) {
  vec3 gTo;
  vec3 res = tierSurface(uTierTo, col, su, gTo);
  tierGlow = gTo;
  if (uTierProg >= 1.0) return res;
  vec3 gFrom;
  vec3 old = tierSurface(uTierFrom, col, su, gFrom);
  float front = uTierProg * 1.15;
  float k = smoothstep(front, front - 0.08, su.x + 0.02 * vnoise(su * 30.0));
  float band = k * (1.0 - smoothstep(0.0, 0.1, front - su.x));
  tierGlow = mix(gFrom, gTo, k) + vec3(0.9, 0.85, 0.6) * band * 0.5;
  return mix(old, res, k) + vec3(1.0, 0.95, 0.75) * band * 0.25;
}
`;

/** How one tier changes a shell's surface without moving it off its team colour. */
export interface TierSurface {
  /** Colour of the tier's detail (chalk, bone, steel, glint), 0xRRGGBB. */
  overlay: number;
  /** Share of the surface the detail covers; the rest keeps the team colour at full strength. */
  cover: number;
  /** Depth of the light-and-dark relief, as a fraction of brightness either way. */
  shade: number;
  /** Detail bands along the spiral. */
  bands: number;
}

/** Chalky rim, calcified ridges, iron hoops and crystal facets, in tier order. */
export const TIER_SURFACES: readonly TierSurface[] = [
  { overlay: 0xf1ead8, cover: 0.06, shade: 0.05, bands: 12 },
  { overlay: 0xefe4c2, cover: 0.06, shade: 0.05, bands: 20 },
  { overlay: 0xc8d0dc, cover: 0.05, shade: 0.05, bands: 8 },
  { overlay: 0xffffff, cover: 0.05, shade: 0.08, bands: 11 },
];

const float = (n: number): string => n.toFixed(3);
const vec = (hex: number): string =>
  `vec3(${[16, 8, 0].map((shift) => float(((hex >> shift) & 255) / 255)).join(', ')})`;

/** One tier's GLSL: relief shades the colour already there, detail covers only `cover` of it. */
function tierBody(t: TierSurface, id: number, cheap: boolean): string {
  const relief =
    id === 3 && !cheap
      ? 'h21(floor(vec2(s * 12.0, a * 6.0))) * 2.0 - 1.0'
      : `sin(s * ${float(t.bands * 6.2832)})`;
  // Iron is painted in linear space, so convert the overlay the same way.
  return `col *= 1.0 + ${float(t.shade)} * (${relief});
    float f = fract(s * ${float(t.bands)});
    float k = 1.0 - smoothstep(${float(t.cover - 0.02)}, ${float(t.cover + 0.02)}, f);
    col = mix(col, pow(${vec(t.overlay)}, vec3(2.2)), k);
    ${id === 3 ? 'glow = vec3(0.12) * k;' : ''}
    return col;`;
}

/** GLSL for the per-tier surface detail; needs `vnoise`/`h21` from the crack shader. */
export function tierDecl(cheap: boolean): string {
  const cases = TIER_SURFACES.map(
    (t, i) => `if (t < ${float(i + 0.5)}) {\n    ${tierBody(t, i, cheap)}\n  }`,
  ).join('\n  ');
  return /* glsl */ `
uniform float uTierFrom;
uniform float uTierTo;
uniform float uTierProg;
vec3 tierGlow = vec3(0.0);
vec3 tierSurface(float t, vec3 col, vec2 su, out vec3 glow) {
  glow = vec3(0.0);
  float s = su.x;
  float a = su.y;
  if (t < -0.5) return col;
  ${cases}
  return col;
}
${TIER_SWEEP}
`;
}

/** Fragment snippet: applies the tier look after pattern and lip. */
export const TIER_COLOR = /* glsl */ `
  diffuseColor.rgb = tierApply(diffuseColor.rgb, vec2(vSpiral, vAround));
`;

/** Emissive addition for crystal glow and the dissolve edge. */
export const TIER_EMISSIVE = /* glsl */ `
totalEmissiveRadiance += tierGlow;
`;
