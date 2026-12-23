/**
 * GLSL chunks injected into MeshToonMaterial for textured, palette-tinted terrain.
 *
 * The look is painted procedurally: clean turf fields, a dripping grass lip over cliff tops
 * (found with the original height map), layered cliff strata and a soil profile inside craters.
 * The neutralised layer textures (mean 0.5) only add a very faint grain, sampled triplanar on
 * full tiers and with one projected sample when `TERRAIN_SINGLE_SAMPLE` is defined.
 */

/** Declarations added to the vertex shader. */
export const TERRAIN_VERTEX_PARS = /* glsl */ `
attribute vec4 aMatW;
varying vec4 vMatW;
varying vec3 vTerrainWorldPos;
varying vec3 vTerrainWorldNormal;
`;

/** Statements appended after `<begin_vertex>`. */
export const TERRAIN_VERTEX_MAIN = /* glsl */ `
vMatW = aMatW;
vTerrainWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
vTerrainWorldNormal = normalize(mat3(modelMatrix) * objectNormal);
`;

/** Declarations added to the fragment shader (needs `TERRAIN_BLASTS` defined). */
export const TERRAIN_FRAGMENT_PARS = /* glsl */ `
varying vec4 vMatW;
varying vec3 vTerrainWorldPos;
varying vec3 vTerrainWorldNormal;
uniform vec3 uTerrainSand;
uniform vec3 uTerrainClay;
uniform vec3 uTerrainSnow;
uniform float uTerrainWater;
uniform float uTerrainSnowStart;
uniform vec3 uTerrainGrass;
uniform vec3 uTerrainGrassEdge;
uniform vec3 uTerrainSoil;
uniform vec3 uTerrainRock;
uniform vec3 uTerrainRockAlt;
uniform vec3 uTerrainDeep;
uniform vec3 uTerrainScorch;
uniform vec4 uTerrainHint;
uniform float uTerrainDeepHeight;
uniform float uTerrainDeepBand;
uniform float uTerrainBare;
uniform vec3 uTerrainTexScale;
uniform vec3 uTerrainTexContrast;
uniform float uTerrainNormalStrength;
uniform sampler2D uTerrainTexGrass;
uniform sampler2D uTerrainTexDirt;
uniform sampler2D uTerrainTexRock;
#ifdef TERRAIN_NORMALS
uniform sampler2D uTerrainNrmGrass;
uniform sampler2D uTerrainNrmDirt;
uniform sampler2D uTerrainNrmRock;
#endif
uniform vec4 uTerrainBlast[TERRAIN_BLASTS];
uniform float uTerrainBlastK[TERRAIN_BLASTS];
uniform sampler2D uTerrainOrigH;
uniform vec2 uTerrainOrigScale;

// Shared between the colour and normal chunks.
vec3 gTerrainLayerW;
vec3 gTerrainTriW;
vec3 gTerrainN;

float terrainHash(vec3 p) {
  p = fract(p * 0.3183099 + vec3(0.71, 0.113, 0.419));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float terrainNoise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(terrainHash(i), terrainHash(i + vec3(1,0,0)), f.x),
        mix(terrainHash(i + vec3(0,1,0)), terrainHash(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(terrainHash(i + vec3(0,0,1)), terrainHash(i + vec3(1,0,1)), f.x),
        mix(terrainHash(i + vec3(0,1,1)), terrainHash(i + vec3(1,1,1)), f.x), f.y),
    f.z);
}
// Crater effects near recent explosions: x grass removed, y scorched rim, z inner soot.
vec3 terrainBlasts(vec3 p, float wob) {
  vec3 r = vec3(0.0);
  for (int i = 0; i < TERRAIN_BLASTS; i++) {
    vec4 b = uTerrainBlast[i];
    if (b.w <= 0.0) continue;
    float d = distance(p, b.xyz) + wob * 0.6;
    r.x = max(r.x, 1.0 - smoothstep(b.w + 0.15, b.w + 0.45, d));
    float rim = smoothstep(b.w - 0.35, b.w + 0.1, d) * (1.0 - smoothstep(b.w + 0.3, b.w + 0.9, d));
    r.y = max(r.y, uTerrainBlastK[i] * rim);
    r.z = max(r.z, uTerrainBlastK[i] * (1.0 - smoothstep(b.w * 0.35, b.w + 0.2, d)));
  }
  return r;
}
// World-space texture lookup: triplanar (3 samples) or one projected sample on cheap tiers.
vec3 terrainSample(sampler2D t, vec3 p, float s) {
  #ifdef TERRAIN_SINGLE_SAMPLE
    vec3 a = abs(gTerrainN);
    vec2 uv = a.y >= max(a.x, a.z) ? p.xz : (a.x > a.z ? p.zy : p.xy);
    return texture2D(t, uv * s).rgb;
  #else
    return texture2D(t, p.zy * s).rgb * gTerrainTriW.x
      + texture2D(t, p.xz * s).rgb * gTerrainTriW.y
      + texture2D(t, p.xy * s).rgb * gTerrainTriW.z;
  #endif
}
// Soft-edged painted patches: two noise octaves pushed through a narrow threshold.
float terrainPatch(vec3 p, float lo) {
  return smoothstep(lo, lo + 0.09, terrainNoise(p) * 0.72 + terrainNoise(p * 2.7 + 11.0) * 0.28);
}
// Sparse rounded pebbles / flecks: one jittered disc per cell (returns coverage).
float terrainDots(vec3 p, float chance, float radius) {
  vec3 c = floor(p);
  vec3 f = fract(p) - 0.5;
  float h = terrainHash(c);
  vec3 o = vec3(terrainHash(c + 1.3), terrainHash(c + 2.6), terrainHash(c + 5.9)) - 0.5;
  float r = radius * (0.6 + 0.8 * terrainHash(c + 9.1));
  return step(1.0 - chance, h) * (1.0 - smoothstep(r - 0.05, r + 0.02, length(f - o * 0.35)));
}
`;

/** Replaces `<color_fragment>`: layer weights, texture detail, palette tint and scorch. */
export const TERRAIN_FRAGMENT_COLOR = /* glsl */ `
#include <color_fragment>
{
  vec3 wp = vTerrainWorldPos;
  // Interpolated normals of thin walls can cancel to ~0: never normalise that (NaN -> white).
  vec3 tn = vTerrainWorldNormal;
  float tnl = dot(tn, tn);
  tn = tnl > 1e-6 ? tn * inversesqrt(tnl) : vec3(0.0, 1.0, 0.0);
  gTerrainN = tn;
  vec3 tw = pow(abs(tn), vec3(4.0));
  gTerrainTriW = tw / max(tw.x + tw.y + tw.z, 1e-4);

  float wob = terrainNoise(wp * 0.45) - 0.5;
  float wob2 = terrainNoise(wp * 0.3 + vec3(0.0, 4.0, 9.0)) - 0.5;
  float fine = terrainNoise(wp * 1.9) - 0.5;
  vec3 bl = terrainBlasts(wp, wob + fine * 0.5);

  // Very faint grain from the neutral texture maps; the look itself is painted procedurally.
  vec3 dGrass = mix(vec3(1.0), terrainSample(uTerrainTexGrass, wp, uTerrainTexScale.x) * 2.0, uTerrainTexContrast.x);
  vec3 dDirt = mix(vec3(1.0), terrainSample(uTerrainTexDirt, wp, uTerrainTexScale.y) * 2.0, uTerrainTexContrast.y);
  vec3 dRock = mix(vec3(1.0), terrainSample(uTerrainTexRock, wp, uTerrainTexScale.z) * 2.0, uTerrainTexContrast.z);

  float h = wp.y + wob2 * 2.0;
  float depth = 1.0 - smoothstep(uTerrainDeepHeight - uTerrainDeepBand, uTerrainDeepHeight, h);
  float up = tn.y;
  // Per-cell material (one-hot weights): sand, clay, rock. Soil is the remainder.
  float wS = vMatW.x;
  float wC = vMatW.y;
  float wR = vMatW.z;
  float ao = vMatW.w;
  float solidMat = clamp(wS + wC + wR, 0.0, 1.0);

  float carved = 0.0;
  float cave = 0.0;
  float lip = 0.0;
  float lipShade = 0.0;
  float below = 0.0; // depth under the original surface of this column (m)
  #ifdef TERRAIN_ORIGINAL_HEIGHT
  float colH = texture2D(uTerrainOrigH, wp.xz * uTerrainOrigScale).r;
  float outH = texture2D(uTerrainOrigH, (wp.xz + tn.xz * 1.4) * uTerrainOrigScale).r;
  float inH = texture2D(uTerrainOrigH, (wp.xz - tn.xz * 1.1) * uTerrainOrigScale).r;
  // Carved: below the original surface here AND in front of the face (natural cliffs are not).
  carved = smoothstep(0.3, 0.6, min(colH, outH) - wp.y + fine * 0.2);
  below = max(colH - wp.y, 0.0);
  // Grass lip: a scalloped, dripping collar of turf hanging over every original cliff top.
  float drip = terrainNoise(vec3(wp.x * 2.1, 3.0, wp.z * 2.1));
  float lipH = 0.22 + 0.45 * terrainNoise(vec3(wp.x * 0.9, 9.0, wp.z * 0.9)) + smoothstep(0.55, 0.85, drip) * 0.55;
  float fromTop = max(inH, colH) - wp.y;
  float steep = 1.0 - smoothstep(0.62, 0.72, up);
  lip = steep * (1.0 - smoothstep(lipH - 0.03, lipH + 0.03, fromTop)) * (1.0 - carved);
  lipShade = steep * (1.0 - smoothstep(lipH, lipH + 0.6, fromTop)) * (1.0 - lip) * (1.0 - carved);
  float roofH = texture2D(uTerrainOrigH, (wp.xz + tn.xz * 2.0) * uTerrainOrigScale).r;
  cave = smoothstep(3.5, 8.0, roofH - wp.y) * (1.0 - carved);
  #endif

  // ---- Grass: clean colour fields, soft large patches, a few painted flecks.
  float macroA = terrainNoise(vec3(wp.x, wp.y * 0.3, wp.z) * 0.032 + 5.0);
  float macroB = terrainNoise(vec3(wp.x, wp.y * 0.3, wp.z) * 0.058 + 23.0);
  float dryness = smoothstep(0.42, 0.66, macroA + (wp.y - uTerrainWater) * 0.008);
  float bareDirt = smoothstep(0.72, 0.75, macroB + uTerrainBare + fine * 0.14) * smoothstep(0.62, 0.85, up);
  vec3 grass = mix(uTerrainGrass, uTerrainGrass * vec3(1.24, 1.04, 0.66), dryness * 0.75);
  grass = mix(grass, uTerrainGrassEdge * 1.12, terrainPatch(wp * vec3(0.24, 0.1, 0.24) + 31.0, 0.56) * 0.8);
  grass = mix(grass, grass * 1.12 + vec3(0.012, 0.012, 0.0), terrainPatch(wp * vec3(0.55, 0.2, 0.55) + 7.0, 0.66) * 0.75);
  #ifdef TERRAIN_FULL
  grass = mix(grass, grass * 0.86, terrainDots(wp * 2.3, 0.24, 0.2) * 0.7);
  grass = mix(grass, grass * 1.18, terrainDots(wp * 3.1 + 4.0, 0.18, 0.16) * 0.7);
  #endif
  grass *= dGrass;

  // ---- Strata: noise-warped layers of uneven thickness with a lit ledge and dark seam.
  float sWarp = terrainNoise(vec3(wp.x * 0.07, wp.y * 0.12, wp.z * 0.07) + 17.0);
  float sT = wp.y * 0.8 + (sWarp - 0.5) * 2.6 + wob * 0.55 + (wp.x * 0.02 - wp.z * 0.014);
  sT += 0.55 * sin(sT * 1.7 + wob2 * 2.0);
  float sCell = floor(sT);
  float sFr = fract(sT);
  float sRnd = terrainHash(vec3(sCell, 3.1, 7.7));
  float sRnd2 = terrainHash(vec3(sCell, 11.3, 1.9));
  float ledge = smoothstep(0.78, 0.84, sFr);
  float seam = 1.0 - smoothstep(0.05, 0.11, sFr);
  float crack = smoothstep(0.7, 0.74, terrainNoise(vec3(wp.x * 1.5, wp.y * 0.22 + sCell * 5.0, wp.z * 1.5)));
  float shade = (0.86 + 0.28 * sRnd2) * (1.0 + 0.2 * ledge) * (1.0 - 0.26 * seam) * (1.0 - 0.2 * crack);
  vec3 cliff = mix(uTerrainRock, uTerrainRockAlt, smoothstep(0.42, 0.5, sRnd)) * shade * dRock;
  cliff = mix(cliff, uTerrainDeep, depth * 0.45 * (1.0 - ledge));
  vec3 clayC = mix(uTerrainClay, uTerrainClay * vec3(1.18, 1.12, 0.9), smoothstep(0.5, 0.6, sRnd)) * shade * dDirt;
  vec3 stone = mix(uTerrainRock * 0.92, uTerrainRockAlt * 0.95, smoothstep(0.55, 0.62, sRnd)) * shade * dRock;

  // ---- Soil profile, seen where ground has been blasted or dug away.
  float bw = below + wob * 0.7 + fine * 0.25;
  vec3 dirt = uTerrainSoil * 0.55;
  dirt = mix(dirt, uTerrainSoil, smoothstep(0.32, 0.38, bw));
  dirt = mix(dirt, uTerrainClay * 1.08, smoothstep(1.3, 1.36, bw));
  dirt = mix(dirt, uTerrainSand * 0.8, smoothstep(2.05, 2.11, bw));
  dirt = mix(dirt, uTerrainSoil * 0.78, smoothstep(2.4, 2.46, bw));
  dirt = mix(dirt, uTerrainDeep, smoothstep(3.6, 3.7, bw));
  dirt = mix(dirt, uTerrainRockAlt * 1.05, terrainDots(wp * 1.5, 0.22, 0.24));
  dirt = mix(dirt, uTerrainSand * 0.9, terrainDots(wp * 3.3 + 8.0, 0.2, 0.2) * 0.8);
  dirt *= dDirt;

  // ---- Sand with soft wind ripples.
  float ripple = sin((wp.x + wp.z * 0.6) * 4.2 + terrainNoise(wp * 0.5) * 9.0);
  vec3 sandC = uTerrainSand * (0.97 + 0.05 * smoothstep(0.55, 0.95, ripple) + 0.06 * wob2);
  sandC = mix(sandC, sandC * 0.82, terrainDots(wp * 2.6 + 2.0, 0.12, 0.14));

  // Compose: cliffs steeper than ~50 degrees, soil profile inside craters, turf elsewhere.
  float flatW = smoothstep(0.6, 0.66, up + wob * 0.06 + fine * 0.04);
  float beachTop = uTerrainWater + 1.0 + 1.5 * smoothstep(0.4, 0.75, macroB);
  float beach = (1.0 - smoothstep(beachTop - 0.12, beachTop + 0.12, wp.y + wob2 * 0.6 + fine * 0.15)) * flatW * (1.0 - wR);
  float grassW = max(flatW * (1.0 - bareDirt), lip) * (1.0 - bl.x) * (1.0 - solidMat) * (1.0 - carved) * (1.0 - beach);
  vec3 bare = mix(uTerrainSoil, uTerrainSand, 0.68) * (0.97 + 0.12 * fine);
  bare = mix(bare, bare * 0.82, terrainDots(wp * 2.2 + 3.0, 0.16, 0.18));
  vec3 col = mix(cliff, bare, flatW);
  col = mix(col, dirt, max(carved, bl.x * flatW));
  col = mix(col, sandC, max(wS, beach));
  col = mix(col, clayC, wC * (1.0 - carved * 0.5));
  col = mix(col, stone, wR);
  col *= 1.0 - 0.34 * lipShade * (1.0 - solidMat * 0.5);
  // Turf hanging over the edge: lighter rounded rim, darker ragged underside.
  vec3 lipCol = grass * (0.82 + 0.45 * smoothstep(0.45, 0.62, up + fine * 0.3));
  col = mix(col, mix(grass, lipCol, lip * (1.0 - flatW)), grassW);
  gTerrainLayerW = vec3(grassW, (1.0 - grassW) * flatW, (1.0 - grassW) * (1.0 - flatW));

  // Wet band at the waterline.
  float wet = 1.0 - smoothstep(0.0, 0.55, wp.y - uTerrainWater - 0.1 + wob2 * 0.3);
  col *= 1.0 - 0.24 * wet;

  // Snow caps: only real peaks, gentle upward faces, never carved ground.
  float snow = smoothstep(uTerrainSnowStart, uTerrainSnowStart + 0.35, wp.y + wob2 * 1.4 + fine * 0.5)
    * smoothstep(0.58, 0.7, up + wob * 0.12) * (1.0 - carved) * (1.0 - bl.x);
  col = mix(col, uTerrainSnow * mix(vec3(0.86, 0.92, 1.06), vec3(1.02), terrainPatch(wp * 0.5, 0.42)), snow);
  gTerrainLayerW *= 1.0 - snow * 0.6;

  // Cave interiors and undersides are dark, with a cool tint.
  col *= mix(vec3(1.0), vec3(0.42, 0.4, 0.55), cave);
  col *= 1.0 - 0.3 * smoothstep(0.1, -0.5, up);

  // Too steep to climb (steeper than 82 degrees or overhanging): cold, dark, upright streaks, so
  // it reads at a glance apart from the warm banks a snail can crawl up.
  float sheer = 1.0 - smoothstep(0.12, 0.2, up);
  float streak = terrainNoise(vec3(wp.x * 3.5, wp.y * 0.35, wp.z * 3.5));
  float grey = dot(col, vec3(0.3, 0.55, 0.15));
  vec3 slate = grey * mix(vec3(0.3, 0.36, 0.55), vec3(0.72, 0.8, 1.0), smoothstep(0.35, 0.65, streak));
  col = mix(col, slate, sheer * (1.0 - cave) * 0.85);
  // Round the snail being driven, hatch those faces amber.
  float near = uTerrainHint.w * (1.0 - smoothstep(2.0, 3.2, distance(wp.xz, uTerrainHint.xz)))
    * step(abs(wp.y - uTerrainHint.y - 0.6), 1.6);
  float hatch = step(0.5, fract((wp.x + wp.z + wp.y * 1.6) * 1.8));
  col = mix(col, vec3(1.0, 0.55, 0.08), near * sheer * hatch * 0.9);

  // Large soft value drift.
  col *= 0.95 + 0.1 * terrainNoise(wp * 0.11 + 3.0);

  // Baked crevice occlusion, tinted cool so shadows stay colourful.
  col *= 1.0 - 0.5 * ao * (0.55 + 0.45 * ao);
  col *= mix(vec3(1.0), vec3(0.92, 0.9, 1.06), ao);

  // Scorch: a charred ring round fresh craters, light soot inside, embers that fade.
  col = mix(col, uTerrainScorch, min(1.0, bl.y * 1.15) * 0.82);
  col = mix(col, uTerrainScorch, bl.z * 0.28);
  col += vec3(0.5, 0.13, 0.0) * smoothstep(0.72, 1.0, bl.y) * terrainDots(wp * 4.0, 0.25, 0.22);
  diffuseColor.rgb *= col;
}
`;

/**
 * Replaces `<normal_fragment_begin>`. With `TERRAIN_NORMALS` the layer normal maps are blended
 * triplanar (whiteout) into the smooth vertex normal; otherwise the standard normal is kept.
 */
export const TERRAIN_NORMAL_BLEND = /* glsl */ `
#include <normal_fragment_begin>
#ifndef TERRAIN_NORMALS
normal = normalize((viewMatrix * vec4(gTerrainN, 0.0)).xyz);
#endif
#ifdef TERRAIN_NORMALS
{
  vec3 p = vTerrainWorldPos;
  vec3 wn = gTerrainN;
  vec3 lw = gTerrainLayerW;
  vec3 s = uTerrainTexScale;
  vec3 nX = (texture2D(uTerrainNrmGrass, p.zy * s.x).xyz * lw.x + texture2D(uTerrainNrmDirt, p.zy * s.y).xyz * lw.y + texture2D(uTerrainNrmRock, p.zy * s.z).xyz * lw.z) * 2.0 - 1.0;
  vec3 nY = (texture2D(uTerrainNrmGrass, p.xz * s.x).xyz * lw.x + texture2D(uTerrainNrmDirt, p.xz * s.y).xyz * lw.y + texture2D(uTerrainNrmRock, p.xz * s.z).xyz * lw.z) * 2.0 - 1.0;
  vec3 nZ = (texture2D(uTerrainNrmGrass, p.xy * s.x).xyz * lw.x + texture2D(uTerrainNrmDirt, p.xy * s.y).xyz * lw.y + texture2D(uTerrainNrmRock, p.xy * s.z).xyz * lw.z) * 2.0 - 1.0;
  nX = vec3(nX.xy * uTerrainNormalStrength + wn.zy, abs(nX.z) * wn.x);
  nY = vec3(nY.xy * uTerrainNormalStrength + wn.xz, abs(nY.z) * wn.y);
  nZ = vec3(nZ.xy * uTerrainNormalStrength + wn.xy, abs(nZ.z) * wn.z);
  vec3 bumped = nX.zyx * gTerrainTriW.x + nY.xzy * gTerrainTriW.y + nZ.xyz * gTerrainTriW.z;
  bumped = dot(bumped, bumped) > 1e-8 ? normalize(bumped) : wn;
  normal = normalize((viewMatrix * vec4(bumped, 0.0)).xyz);
}
#endif
`;
