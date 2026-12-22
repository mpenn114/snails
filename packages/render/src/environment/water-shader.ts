/** GLSL for the stylised water (shore foam, depth gradient, sparkles, gentle waves). */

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
 * Fragment shader. The water map gives the depth (metres over the terrain) and the distance to
 * the nearest shore: together they drive the turquoise-to-blue colour and the animated foam bands,
 * so foam hugs the coast. Ripples are two scrolling samples of a tileable noise texture at
 * unrelated scales. Defines: RIPPLES (one layer), TWO_LAYERS (second layer + sparkles).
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
uniform sampler2D uHeights; // r = terrain height, g = distance to shore
uniform sampler2D uNoise;
uniform vec2 uInvSize;
uniform vec4 uHalf; // centre.xz, half-size.xz (metres)
uniform float uHasMap;
#include <fog_pars_fragment>
varying vec3 vWorld;

float hash2(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

void main() {
  vec2 p = vWorld.xz;
  float depth = 8.0;
  float shore = 40.0;
  if (uHasMap > 0.5) {
    vec2 m = texture2D(uHeights, clamp(p * uInvSize, 0.0, 1.0)).rg;
    // Outside the map the border texel is extrapolated, so add the distance past the border.
    float outside = length(max(abs(p - uHalf.xy) - uHalf.zw, 0.0));
    depth = mix(uLevel - m.r, 8.0, smoothstep(0.0, 2.0, outside));
    shore = m.g + outside;
  }
  vec3 v = normalize(cameraPosition - vWorld);
  float dist = length(cameraPosition - vWorld);
  float wob = texture2D(uNoise, p * 0.06 + uTime * vec2(0.012, -0.009)).r;
  float fine = texture2D(uNoise, p * 0.23 - uTime * vec2(0.03, 0.021)).r;

  vec3 n = vec3(0.0, 1.0, 0.0);
  #ifdef RIPPLES
  vec2 g = (texture2D(uNoise, p * 0.045 + uTime * vec2(0.014, 0.008)).gb - 0.5) * 0.22;
  #ifdef TWO_LAYERS
  vec2 q = mat2(0.8, 0.6, -0.6, 0.8) * p;
  g += (texture2D(uNoise, q * 0.17 - uTime * vec2(0.031, 0.024)).gb - 0.5) * 0.12;
  #endif
  n = normalize(vec3(g.x, 1.0, g.y));
  #endif

  // Turquoise shelf round the coast grading into deep blue.
  float d = shore + (wob - 0.5) * 3.0;
  vec3 mid = mix(uShallow, uDeep, 0.5);
  vec3 col = mix(uShallow, mid, smoothstep(0.5, 5.0, d));
  col = mix(col, uDeep, smoothstep(4.0, 16.0, d));
  // Broad soft patches so open sea is not one flat tone.
  float swell = texture2D(uNoise, p * 0.009 + uTime * 0.002).r - 0.5;
  col = mix(col, swell > 0.0 ? uShallow : uDeep * 0.75, abs(swell) * 0.35);
  // Dappled light (caustic-like lines) in the shallows, and soft wave shading further out.
  float line = 1.0 - smoothstep(0.0, 0.07, abs(wob - fine));
  col += uShallow * line * 0.22 * (1.0 - smoothstep(1.0, 7.0, d));
  col *= 1.0 + (n.x + n.z) * 0.35;

  float fres = pow(1.0 - max(dot(n, v), 0.0), 4.0);
  vec3 rdir = reflect(-v, n);
  float ry = max(rdir.y, 0.0);
  vec3 sky = mix(uSkyHorizon, uSkyMid, smoothstep(0.0, 0.18, ry));
  sky = mix(sky, uSkyTop, smoothstep(0.15, 0.7, ry));
  col = mix(col, sky, clamp(fres * 0.7 + 0.03, 0.0, 0.6));
  // Soft sun path that survives distance.
  float toSun = max(dot(rdir, uSunDir), 0.0);
  col += uSunColor * (pow(toSun, 30.0) * 0.07 + pow(toSun, 220.0) * 0.3);

  // Twinkling star-shaped sparkles, one possible per cell, denser towards the sun.
  float spark = 0.0;
  #ifdef TWO_LAYERS
  vec2 cell = p * 0.9;
  vec2 id = floor(cell);
  float rnd = hash2(id);
  vec2 o = fract(cell) - 0.5 - (vec2(hash2(id + 3.1), hash2(id + 7.7)) - 0.5) * 0.5;
  float tw = pow(max(sin(uTime * (1.3 + rnd) + rnd * 40.0), 0.0), 8.0);
  float star = max(0.0, 1.0 - length(o) * 9.0) + max(0.0, 1.0 - (abs(o.x) * 30.0 + abs(o.y) * 4.5))
    + max(0.0, 1.0 - (abs(o.y) * 30.0 + abs(o.x) * 4.5));
  spark = step(0.9 - pow(toSun, 4.0) * 0.2, rnd) * star * tw * (1.0 - smoothstep(25.0, 70.0, dist));
  #endif

  // Foam: a soft collar at the coast, then thin wave lines rolling in and fading out.
  float aa = clamp(fwidth(shore), 0.02, 0.5);
  float edgeD = shore + (fine - 0.5) * 0.7;
  float collar = 1.0 - smoothstep(0.55 - aa, 0.55 + aa, edgeD + 0.12 * sin(uTime * 1.3 + wob * 9.0));
  float phase = fract((edgeD + (wob - 0.5) * 1.8) * 0.55 + uTime * 0.16);
  float width = 0.07 * (1.0 - smoothstep(0.8, 3.6, edgeD));
  float wave = 1.0 - smoothstep(width, width + aa * 0.6, abs(phase - 0.5));
  wave *= smoothstep(0.32, 0.55, fine + wob * 0.4) * step(0.01, width) * (1.0 - smoothstep(2.5, 3.6, edgeD));
  float shallowFoam = 1.0 - smoothstep(0.03, 0.18, depth);
  float foam = clamp(max(max(collar, shallowFoam), wave * 0.75), 0.0, 1.0);
  col = mix(col, uFoam, foam);
  col += spark * 0.9;

  // Shallows let the terrain show through; deep water is nearly opaque.
  float alpha = mix(max(uOpacity - 0.12, 0.5), 1.0, smoothstep(0.1, 2.5, depth));
  alpha = mix(alpha, 1.0, max(foam, fres * 0.5));
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  // Water fogs later than terrain so the sea keeps colour at wide distances, yet still reaches
  // the exact haze colour at the fog far plane.
  float fogF = smoothstep(fogNear, fogFar, vFogDepth);
  fogF = fogF * fogF * (2.0 - fogF);
  // Grazing view angles (the far sea under the horizon) dissolve into the haze: no hard seam.
  float graze = 1.0 - smoothstep(0.0, 0.04, v.y);
  fogF = max(fogF, pow(graze, 1.6));
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogF);
}`;
