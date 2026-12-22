/** GLSL of the cloud puffs: noisy billboards shaded as toon volumes or as burning gas. */

/** Instanced camera-facing quad, pulled towards the camera so it never slices the ground. */
export const CLOUD_VERT = /* glsl */ `
attribute vec3 aOffset;
attribute vec4 aShape; // size, rotation, erosion, seed
attribute vec4 aColour; // rgb, opacity
attribute vec4 aLook; // heat, kind, floorY, stretch
varying vec2 vUv;
varying vec2 vLocal;
varying vec4 vColour;
varying vec4 vLook;
varying vec2 vErode; // erosion, seed
varying float vHeight;
void main() {
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec2 c = position.xy * 2.0;
  float s = aShape.x;
  vec3 world = aOffset + (right * c.x + up * c.y * aLook.w) * s;
  vec3 toCam = cameraPosition - world;
  float len = length(toCam);
  world += toCam / max(len, 0.001) * min(s * 0.9, len * 0.5);
  vHeight = (aOffset.y + (up.y * c.y * aLook.w + right.y * c.x) * s - aLook.z) / max(s, 0.001);
  // Scale the quad so pulling it closer keeps its apparent size.
  float shrink = 1.0 - min(s * 0.9, len * 0.5) / max(len, 0.001);
  vec3 centre = aOffset + (cameraPosition - aOffset) * (1.0 - shrink);
  world = centre + (right * c.x + up * c.y * aLook.w) * s * shrink;
  float co = cos(aShape.y);
  float si = sin(aShape.y);
  vUv = mat2(co, si, -si, co) * c;
  vLocal = c;
  vColour = aColour;
  vLook = aLook;
  vErode = aShape.zw;
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
}`;

/**
 * Kind 0 = lumpy toon smoke, 1 = fireball, 2 = soft mist. Output is premultiplied so smoke
 * (alpha blended) and fire (mostly additive) share one sorted draw call.
 */
export const CLOUD_FRAG = /* glsl */ `
uniform sampler2D uNoise;
varying vec2 vUv;
varying vec2 vLocal;
varying vec4 vColour;
varying vec4 vLook;
varying vec2 vErode;
varying float vHeight;
void main() {
  float seed = vErode.y;
  float erode = vErode.x;
  vec2 q = vUv * 0.28 + vec2(seed * 7.31, seed * 3.17);
  vec4 n = texture2D(uNoise, q);
  vec4 m = texture2D(uNoise, q * 2.3 + vec2(0.0, -erode * 0.35));
  float r = length(vLocal);
  float kind = vLook.y;
  float soft = kind > 1.5 ? 0.6 : 0.09;
  // Cauliflower rim: low frequency lobes plus fine bites.
  float edge = r + (n.r - 0.5) * 0.75 + (m.g - 0.5) * 0.3;
  float a = 1.0 - smoothstep(0.88 - soft, 0.88, edge);
  float body = m.r * 0.65 + n.g * 0.35 + (1.0 - r) * 0.25;
  a *= smoothstep(erode - 0.1, erode + 0.06, body);
  a *= smoothstep(-0.35, 0.25, vHeight) * vColour.a;
  if (a < 0.01) discard;
  vec3 col;
  float glow = 0.0;
  if (kind > 0.5 && kind < 1.5) {
    float t = vLook.x * 1.25 - r * 0.45 + (m.r - 0.5) * 1.5 + (n.g - 0.5) * 0.7;
    vec3 base = vColour.rgb;
    col = base * vec3(0.66, 0.46, 0.46) + vec3(0.02, 0.004, 0.0);
    col = mix(col, base * vec3(0.92, 0.68, 0.62) + vec3(0.02), smoothstep(0.02, 0.1, t));
    col = mix(col, base * 1.1 + vec3(0.03, 0.02, 0.0), smoothstep(0.22, 0.3, t));
    col = mix(col, base * 1.05 + vec3(0.25, 0.42, 0.02), smoothstep(0.52, 0.6, t));
    col = mix(col, vec3(1.7, 1.45, 0.65), smoothstep(0.92, 1.02, t));
    glow = smoothstep(0.55, 1.0, t) * 0.25;
  } else {
    // Fake sphere normal, bumped by the noise, lit from the upper left in three toon bands.
    vec2 bump = vec2(n.r - 0.5, n.g - 0.5) * 1.3 + vec2(m.g - 0.5, m.r - 0.5) * 0.7;
    vec2 p = vLocal / 0.9 + bump;
    float z = sqrt(max(0.0, 1.0 - dot(p, p)));
    float lit = dot(normalize(vec3(p, z + 0.15)), normalize(vec3(-0.45, 0.72, 0.52)));
    float band = 0.58 + 0.26 * smoothstep(0.18, 0.26, lit) + 0.22 * smoothstep(0.66, 0.74, lit);
    col = vColour.rgb * mix(band, 0.92, step(1.5, kind));
    // Fire light bouncing into the underside of fresh smoke.
    col += vec3(0.75, 0.2, 0.02) * vLook.x * smoothstep(-0.15, -0.8, p.y + (m.r - 0.5));
  }
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a, a * (1.0 - glow));
}`;
