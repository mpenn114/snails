/** GLSL for the stylised water (toon foam bands, depth gradient, gentle waves). */

/** Vertex shader: gentle layered sine waves (only compiled in with `WAVES`). */
export const WATER_VERT = /* glsl */ `
#include <fog_pars_vertex>
uniform float uTime;
uniform float uWaveAmp;
varying vec3 vWorld;
float waveHeight(vec2 p, float t) {
  return (sin(p.x * 0.7 + t * 0.9) + sin(p.y * 0.9 - t * 0.7) + sin((p.x + p.y) * 0.45 + t * 0.6)) * uWaveAmp * 0.33;
}
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  #ifdef WAVES
  w.y += waveHeight(w.xz, uTime);
  #endif
  vWorld = w.xyz;
  vec4 mvPosition = viewMatrix * w;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

/**
 * Fragment shader. Depth (metres of water over the terrain, from the height texture) drives the
 * shallow-to-deep colour and the shoreline foam, so foam follows the terrain edge. Ripples are two
 * rotated, differently scaled and domain-warped layers so the pattern never visibly tiles; fresnel
 * blends in a sky tint. Needs OES_standard_derivatives on WebGL1 (three enables it). Defines: RIPPLES (one layer), TWO_LAYERS (second layer + glints).
 */
export const WATER_FRAG = /* glsl */ `
uniform float uTime;
uniform vec3 uShallow;
uniform vec3 uDeep;
uniform vec3 uSkyTop;
uniform vec3 uSkyMid;
uniform vec3 uSkyHorizon;
uniform vec3 uFoam;
uniform vec3 uSunDir; // towards the sun
uniform vec3 uSunColor;
uniform float uOpacity;
uniform float uLevel;
uniform sampler2D uHeights;
uniform vec2 uInvSize;
uniform vec4 uHalf; // centre.xz, half-size.xz (metres)
uniform float uHasMap;
#include <fog_pars_fragment>
varying vec3 vWorld;

// Cheap smooth pseudo-noise in 0..1 (sums of sines at incommensurate angles, no texture).
float wnoise(vec2 p, float t) {
  float a = sin(p.x * 1.7 + t) * sin(p.y * 2.1 - t * 0.8);
  float b = sin((p.x + p.y * 0.7) * 3.1 + t * 0.5) * sin((p.x * 0.6 - p.y) * 2.7 - t * 0.6);
  return clamp(0.5 + 0.35 * a + 0.3 * b, 0.0, 1.0);
}

#ifdef RIPPLES
// Slope of one ripple layer: p is rotated by angle a and scaled by s.
vec2 rippleSlope(vec2 p, float a, float s, float t) {
  vec2 q = vec2(cos(a) * p.x - sin(a) * p.y, sin(a) * p.x + cos(a) * p.y) * s;
  return vec2(
    cos(q.x + t) + cos(q.x * 0.53 + q.y * 0.71 - t * 0.8),
    cos(q.y * 1.13 - t * 0.9) + cos(q.y * 0.61 - q.x * 0.43 + t * 0.7));
}
#endif

// Largest terrain height within a small ring around p (cliff bases: the depth texture jumps from
// deep to dry inside one cell, so depth alone gives almost no foam there). 0 = open water.
// Returns the nearest ring radius (1..N) that touches land, as a 0..1 closeness (1 = at the edge).
float shoreCloseness(vec2 p) {
  vec2 e = vec2(1.0, 0.0);
  float best = 0.0;
  #ifdef TWO_LAYERS
  for (int i = 1; i <= 3; i++) {
    float r = float(i) * 0.75;
    float hi = max(
      max(texture2D(uHeights, clamp((p + e.xy * r) * uInvSize, 0.0, 1.0)).r, texture2D(uHeights, clamp((p - e.xy * r) * uInvSize, 0.0, 1.0)).r),
      max(texture2D(uHeights, clamp((p + e.yx * r) * uInvSize, 0.0, 1.0)).r, texture2D(uHeights, clamp((p - e.yx * r) * uInvSize, 0.0, 1.0)).r));
    if (hi > uLevel - 0.02) best = max(best, 1.0 - float(i - 1) / 3.0);
  }
  #else
  float hi = max(
    max(texture2D(uHeights, clamp((p + e.xy * 1.5) * uInvSize, 0.0, 1.0)).r, texture2D(uHeights, clamp((p - e.xy * 1.5) * uInvSize, 0.0, 1.0)).r),
    max(texture2D(uHeights, clamp((p + e.yx * 1.5) * uInvSize, 0.0, 1.0)).r, texture2D(uHeights, clamp((p - e.yx * 1.5) * uInvSize, 0.0, 1.0)).r));
  if (hi > uLevel - 0.02) best = 0.6;
  #endif
  return best;
}


void main() {
  vec2 p = vWorld.xz;
  float depth = 8.0;
  float edge = 0.0;
  float dist0 = length(cameraPosition - vWorld);
  if (uHasMap > 0.5) {
    float h = texture2D(uHeights, clamp(p * uInvSize, 0.0, 1.0)).r;
    vec2 beyond = max(abs(p - uHalf.xy) - uHalf.zw, 0.0);
    // Outside the map the clamped border texel is extrapolated, so a shallow border cell used to
    // sweep the depth contour (foam ring/band) across open sea as dotted speckles. Blend to deep
    // water within a couple of metres past the border instead.
    float outside = length(beyond);
    depth = mix(uLevel - h + outside * 0.5, 8.0, smoothstep(0.0, 2.0, outside));
    #if defined(RIPPLES)
    // Skip the map border (its texels are not real shore) and distant water.
    vec2 inner = max(abs(p - uHalf.xy) - (uHalf.zw - 3.0), 0.0);
    if (dot(inner, inner) < 1e-4 && dist0 < 90.0) edge = shoreCloseness(p);
    #endif
  }
  vec3 v = normalize(cameraPosition - vWorld);
  float dist = length(cameraPosition - vWorld);

  // Surface normal: slow domain warp breaks up any visible repetition.
  vec3 n = vec3(0.0, 1.0, 0.0);
  float glint = 0.0;
  #ifdef RIPPLES
  vec2 wp = p + vec2(sin(p.y * 0.21 + uTime * 0.11), cos(p.x * 0.17 - uTime * 0.09)) * 2.5;
  vec2 g = rippleSlope(wp, 0.55, 0.62, uTime * 1.0) * 0.035;
  #ifdef TWO_LAYERS
  float fine = 1.0 - smoothstep(50.0, 150.0, dist);
  g += rippleSlope(wp + 7.3, -1.05, 1.57, uTime * 1.35) * 0.022 * fine;
  #endif
  n = normalize(vec3(g.x, 1.0, g.y));
  #ifdef TWO_LAYERS
  // Toon sun glints: small hard-edged sparkles where a ripple faces the sun.
  float spec = dot(n, normalize(uSunDir + v));
  // Sparkles: tight lobe broken up by fast noise so the sun mirror point is a scatter of glints,
  // never a solid white patch; they fade with the fine ripples.
  // Anti-aliased (screen-space derivative width) and faded out well before the far ripple range:
  // a hard step on a sub-pixel lobe aliased into a dotted white patch around the sun mirror point.
  float aa = max(fwidth(spec), 1e-5);
  float glintFade = 1.0 - smoothstep(25.0, 60.0, dist);
  glint = smoothstep(0.9992 - aa, 0.9992 + aa, spec) * smoothstep(0.55, 0.61, wnoise(p * 2.6, uTime * 1.7)) * fine * glintFade * (1.0 - smoothstep(0.0005, 0.004, aa));
  #endif
  #endif

  // Depth colour: shallow turquoise to deep blue, lightly banded.
  float t = smoothstep(0.0, 2.5, depth);
  t = mix(t, floor(t * 4.0 + 0.5) / 4.0, 0.3);
  vec3 col = mix(uShallow, uDeep, t);
  // Large-scale colour drift (slow patches of deeper/lighter water) keeps wide shots from reading
  // as one flat blue; it is distance independent so it survives where ripples fade.
  float swell = wnoise(p * 0.045, uTime * 0.03) * 0.6 + wnoise(p * 0.13 + 5.0, -uTime * 0.04) * 0.4;
  col = mix(col, mix(uDeep * 0.82, uShallow, 0.55), (swell - 0.5) * 0.45 * smoothstep(1.2, 4.0, depth));
  // Wet edge: water darkens and saturates close to rock.
  col = mix(col, uDeep * 0.7, edge * 0.28);

  // Fresnel: grazing views reflect the sky (horizon colour low, zenith colour high).
  float fres = pow(1.0 - max(dot(n, v), 0.0), 5.0);
  vec3 rdir = reflect(-v, n);
  // Vertical gradient (haze low, blue mid, zenith high) plus a soft cloud-like brightening.
  float ry = max(rdir.y, 0.0);
  vec3 sky = mix(uSkyHorizon, uSkyMid, smoothstep(0.0, 0.18, ry));
  sky = mix(sky, uSkyTop, smoothstep(0.15, 0.7, ry));
  float cloudy = smoothstep(0.55, 0.85, wnoise(rdir.xz / (ry + 0.25) * 1.3, uTime * 0.05));
  sky = mix(sky, vec3(1.0), cloudy * 0.18 * smoothstep(0.02, 0.2, ry));
  // Sun side of the sky is warmer and brighter, so the reflection echoes the dome.
  float sunLobe = pow(max(dot(rdir, uSunDir), 0.0), 6.0);
  sky = mix(sky, uSunColor, sunLobe * 0.3);
  col = mix(col, sky, clamp(fres * 0.6 + 0.04 + sunLobe * 0.05, 0.0, 0.45));
  // Broad toon sun path: a soft band of brighter water towards the sun that survives distance.
  float path = smoothstep(0.8, 0.99, dot(rdir, uSunDir));
  col = mix(col, uSunColor, path * (0.06 + 0.1 * swell));
  col += glint * 0.4;

  // Shoreline foam follows the depth contour (the terrain edge): a thin bright rim, a broken
  // band whose edge is eaten by noise, and one wave ring lapping outward.
  float lap = sin(uTime * 0.8 + wnoise(p * 0.5, 0.0) * 4.0) * 0.5 + 0.5;
  float nz = wnoise(p * 1.3, uTime * 0.7);
  float nz2 = wnoise(p * 3.1 + 11.0, -uTime * 0.9);
  float rim = 1.0 - smoothstep(0.05, 0.14, depth + (nz2 - 0.5) * 0.08);
  float bandW = 0.28 + lap * 0.22;
  float band = 1.0 - smoothstep(0.0, 0.06, depth - bandW * (0.35 + nz * 1.1));
  float ringD = 0.95 + lap * 0.5;
  float ring = (1.0 - smoothstep(0.0, 0.05, abs(depth - ringD) - 0.035 * nz2)) * step(0.52, nz) * (1.0 - lap * 0.6);
  float foam = clamp(max(max(rim, band * 0.95), ring * 0.8), 0.0, 1.0);
  // Cliff-base foam fallback: broken lapping band within ~2 m of land whatever the depth says.
  float lapEdge = 0.55 + 0.45 * lap;
  float edgeFoam = step(1.0 - edge * lapEdge, nz * 0.8 + nz2 * 0.35) * step(0.01, edge);
  // Only where the depth contour cannot help (steep drop): gentle shores keep their depth foam.
  foam = max(foam, edgeFoam * 0.9 * smoothstep(0.5, 1.4, depth));
  col = mix(col, uFoam, foam);

  // Shallows let the terrain show through; deep water is nearly opaque.
  float alpha = mix(max(uOpacity - 0.12, 0.5), 1.0, smoothstep(0.1, 2.5, depth));
  alpha = mix(alpha, 1.0, max(foam, fres * 0.5));
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  // Water fogs later than terrain (cubic-ish ease) so the sea keeps colour and detail at wide
  // distances, yet still reaches the exact haze colour at the fog far plane (soft horizon).
  float fogF = smoothstep(fogNear, fogFar, vFogDepth);
  fogF = fogF * fogF * (2.0 - fogF);
  // Grazing view angles (the far sea just under the horizon) always dissolve into the haze, so the
  // sea/sky boundary has no seam however far the fog plane is; a pure function of view angle.
  float graze = 1.0 - smoothstep(0.0, 0.03, v.y);
  fogF = max(fogF, graze * graze);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogF);
}`;
