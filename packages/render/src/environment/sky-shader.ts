/**
 * Sky dome shader: gradient, sun glow and disc, drifting clouds and distant garden silhouettes.
 * It deliberately skips tone mapping so the horizon equals the scene fog colour.
 */
export const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

/** Fragment shader; `vDir` is the view direction from the camera. */
export const SKY_FRAG = /* glsl */ `
uniform vec3 uTop;
uniform vec3 uMid;
uniform vec3 uWarm;
uniform vec3 uHaze;
uniform vec3 uSunColor;
uniform vec3 uSunDir;
uniform vec3 uCloudLit;
uniform vec3 uCloudShade;
uniform vec3 uSil;
uniform float uStars;
uniform float uDrift; // cloud rotation in turns
uniform sampler2D uClouds;
uniform sampler2D uGarden;
uniform vec4 uRanges; // cloud min/max, garden min/max elevation (radians)
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float h = max(d.y, 0.0);
  float el = asin(clamp(d.y, -1.0, 1.0));
  float u = atan(d.x, d.z) / 6.2831853;
  // Azimuthal closeness to the sun (1 = towards the sun, 0 = away), ignoring elevation.
  float side = dot(normalize(d.xz + 1e-5), normalize(uSunDir.xz + 1e-5)) * 0.5 + 0.5;
  vec3 col = mix(uMid, uTop, smoothstep(0.08, 0.65, h));
  vec3 band = mix(uHaze, uWarm, pow(side, 3.0));
  col = mix(band, col, smoothstep(0.0, 0.22, h));
  float s = max(dot(d, uSunDir), 0.0);
  col = mix(col, uSunColor, pow(s, 6.0) * 0.3 + pow(s, 40.0) * 0.45);

  if (uStars > 0.0) {
    vec2 cell = vec2(u * 420.0, el * 140.0);
    vec2 id = floor(cell);
    float rnd = fract(sin(dot(id, vec2(127.1, 311.7))) * 43758.5453);
    float star = step(0.975, rnd) * smoothstep(0.22, 0.05, length(fract(cell) - 0.5));
    col += star * uStars * smoothstep(0.12, 0.45, h);
  }

  // Sun disc: over 1.0 so bloom gives it a halo.
  col += uSunColor * smoothstep(0.9988, 0.9992, s) * 1.4;

  float cv = (el - uRanges.x) / (uRanges.y - uRanges.x);
  if (cv > 0.0 && cv < 1.0) {
    vec4 c = texture2D(uClouds, vec2(u + uDrift, cv));
    vec3 cc = mix(uCloudShade, uCloudLit, c.r);
    // Silver lining towards the sun; atmospheric fade low down.
    cc += uSunColor * pow(s, 8.0) * 0.25 * (1.0 - c.a * 0.5);
    cc = mix(uHaze, cc, 0.45 + 0.55 * smoothstep(0.02, 0.2, el));
    col = mix(col, cc, c.a * smoothstep(0.015, 0.06, el));
  }

  // Pure haze at and below the horizon (matches scene fog).
  col = mix(uHaze, col, smoothstep(-0.006, 0.02, d.y));

  float gv = (el - uRanges.z) / (uRanges.w - uRanges.z);
  if (gv > 0.0 && gv < 1.0) {
    vec4 g = texture2D(uGarden, vec2(u, gv));
    float base = smoothstep(-0.03, 0.1, el);
    vec3 far = mix(uHaze, uSil, 0.3 + 0.12 * base);
    vec3 near = mix(uHaze, uSil, 0.52 + 0.18 * base);
    // Bases dissolve into mist, so the sea never cuts them with a hard edge.
    float mist = smoothstep(-0.028, 0.045, el);
    col = mix(col, far, g.r * mist);
    col = mix(col, near, g.g * mist);
  }
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;
