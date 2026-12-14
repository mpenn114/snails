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
 * blends in a sky tint. Defines: RIPPLES (one layer), TWO_LAYERS (second layer + glints).
 */
export const WATER_FRAG = /* glsl */ `
uniform float uTime;
uniform vec3 uShallow;
uniform vec3 uDeep;
uniform vec3 uSkyTop;
uniform vec3 uSkyHorizon;
uniform vec3 uFoam;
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

void main() {
  vec2 p = vWorld.xz;
  float depth = 8.0;
  if (uHasMap > 0.5) {
    float h = texture2D(uHeights, clamp(p * uInvSize, 0.0, 1.0)).r;
    vec2 beyond = max(abs(p - uHalf.xy) - uHalf.zw, 0.0);
    depth = uLevel - h + length(beyond) * 0.5;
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
  float fine = 1.0 - smoothstep(30.0, 80.0, dist);
  g += rippleSlope(wp + 7.3, -1.05, 1.57, uTime * 1.35) * 0.022 * fine;
  #endif
  n = normalize(vec3(g.x, 1.0, g.y));
  #ifdef TWO_LAYERS
  // Toon sun glints: small hard-edged sparkles where a ripple faces the sun.
  vec3 sunDir = normalize(vec3(0.45, 0.75, 0.35));
  float spec = dot(n, normalize(sunDir + v));
  glint = step(0.9985, spec) * fine;
  #endif
  #endif

  // Depth colour: shallow turquoise to deep blue, lightly banded.
  float t = smoothstep(0.0, 2.5, depth);
  t = mix(t, floor(t * 4.0 + 0.5) / 4.0, 0.3);
  vec3 col = mix(uShallow, uDeep, t);

  // Fresnel: grazing views reflect the sky (horizon colour low, zenith colour high).
  float fres = pow(1.0 - max(dot(n, v), 0.0), 5.0);
  vec3 rdir = reflect(-v, n);
  vec3 sky = mix(uSkyHorizon, uSkyTop, smoothstep(0.0, 0.5, rdir.y));
  col = mix(col, sky, clamp(fres * 0.6 + 0.03, 0.0, 0.45));
  col += glint * 0.5;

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
  col = mix(col, uFoam, foam);

  // Shallows let the terrain show through; deep water is nearly opaque.
  float alpha = mix(max(uOpacity - 0.12, 0.5), 1.0, smoothstep(0.1, 2.5, depth));
  alpha = mix(alpha, 1.0, max(foam, fres * 0.5));
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;
