import * as THREE from 'three';

const DOT_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vColour;
void main() {
  vUv = position.xy * 2.0;
  vec4 mv = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  float size = length(instanceMatrix[0].xyz);
  mv.xy += position.xy * size * 3.0;
  #ifdef USE_INSTANCING_COLOR
  vColour = instanceColor;
  #else
  vColour = vec3(1.0);
  #endif
  gl_Position = projectionMatrix * mv;
}`;

const DOT_FRAG = /* glsl */ `
uniform vec3 uInk;
varying vec2 vUv;
varying vec3 vColour;
void main() {
  float r = length(vUv) * 1.5;
  float aa = fwidth(r);
  float core = 1.0 - smoothstep(0.66 - aa, 0.66 + aa, r);
  float rim = 1.0 - smoothstep(0.96 - aa, 0.96 + aa, r);
  float shade = (1.0 - smoothstep(0.96, 1.45, r)) * 0.28;
  float a = max(rim, shade);
  if (a < 0.01) discard;
  vec3 fill = mix(vColour, vec3(1.0), 1.0 - smoothstep(0.0, 0.55, r));
  vec3 col = mix(uInk, fill, core);
  gl_FragColor = vec4(col, a);
  #include <colorspace_fragment>
}`;

const MARK_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = position.xz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const MARK_FRAG = /* glsl */ `
uniform vec3 uColour;
uniform vec3 uInk;
uniform float uTime;
varying vec2 vUv;
float band(float d, float half_, float aa) {
  return 1.0 - smoothstep(half_ - aa, half_ + aa, abs(d));
}
void main() {
  float r = length(vUv);
  float a = atan(vUv.y, vUv.x) / 6.2832;
  float aa = fwidth(r) * 1.2;
  // Rotating dashed outer ring, a solid inner ring and a bull's-eye.
  float dash = smoothstep(0.08, 0.14, abs(fract(a * 4.0 + uTime * 0.25) - 0.5));
  float pulse = fract(uTime * 0.8);
  float fill = max(band(r - 0.82, 0.085, aa) * dash, band(r - 0.5, 0.055, aa));
  fill = max(fill, 1.0 - smoothstep(0.14 - aa, 0.14 + aa, r));
  float ink = max(band(r - 0.82, 0.15, aa) * smoothstep(0.04, 0.1, abs(fract(a * 4.0 + uTime * 0.25) - 0.5)), band(r - 0.5, 0.11, aa));
  ink = max(ink, 1.0 - smoothstep(0.21 - aa, 0.21 + aa, r));
  float ripple = band(r - (0.2 + 0.75 * pulse), 0.03, aa) * (1.0 - pulse);
  float alpha = max(fill, max(ink * 0.8, ripple * 0.8));
  alpha = max(alpha, (1.0 - smoothstep(0.5, 0.9, r)) * 0.14);
  if (alpha < 0.01) discard;
  vec3 col = mix(uColour, uInk, clamp(ink - fill, 0.0, 1.0));
  col = mix(col, vec3(1.0), ripple);
  gl_FragColor = vec4(col, alpha);
  #include <colorspace_fragment>
}`;

/** Billboarded round dots with a white-hot centre and ink rim, tinted per instance. */
export function createDotMaterial(ink: number, seeThrough: boolean): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: DOT_VERT,
    fragmentShader: DOT_FRAG,
    uniforms: { uInk: { value: new THREE.Color(ink) } },
    transparent: true,
    depthWrite: false,
    depthTest: !seeThrough,
  });
}

/** The landing target lying on the ground; set `uColour` and `uTime`. */
export function createMarkerMaterial(ink: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: MARK_VERT,
    fragmentShader: MARK_FRAG,
    uniforms: {
      uColour: { value: new THREE.Color(0xffffff) },
      uInk: { value: new THREE.Color(ink) },
      uTime: { value: 0 },
    },
    transparent: true,
    depthWrite: false,
    depthTest: false,
    side: THREE.DoubleSide,
  });
}

/** A downward chevron (unit sized, tip at the origin) that bobs above the landing point. */
export function createChevronGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(0.6, 0.7);
  shape.lineTo(0.3, 0.7);
  shape.lineTo(0, 0.36);
  shape.lineTo(-0.3, 0.7);
  shape.lineTo(-0.6, 0.7);
  shape.closePath();
  return new THREE.ShapeGeometry(shape);
}
