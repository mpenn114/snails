/** Dusk fireflies: one additive point cloud animated entirely in the vertex shader. */
import * as THREE from 'three';
import type { QualityTier } from '../quality.js';
import type { Bounds3 } from './lighting.js';

/** Fireflies handle; hidden until a mood asks for them. */
export interface Fireflies {
  points: THREE.Points;
  update(dt: number): void;
  dispose(): void;
}

const VERT = /* glsl */ `
uniform float uTime;
attribute float aPhase;
varying float vGlow;
void main() {
  float t = uTime + aPhase * 40.0;
  vec3 p = position + vec3(sin(t * 0.5 + aPhase * 6.0), sin(t * 0.8) * 0.5, cos(t * 0.4 + aPhase * 9.0));
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vGlow = 0.45 + 0.55 * max(sin(t * (1.2 + aPhase)), 0.0);
  gl_PointSize = clamp(260.0 / -mv.z, 3.0, 22.0);
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = /* glsl */ `
varying float vGlow;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  float a = smoothstep(1.0, 0.0, r);
  gl_FragColor = vec4(vec3(1.0, 0.92, 0.35) * (a * a + step(r, 0.25)) * vGlow * 1.3, a);
  #include <colorspace_fragment>
}`;

/** Scatters fireflies above the middle of the playfield (fewer on the phone). */
export function createFireflies(bounds: Bounds3, tier: QualityTier): Fireflies {
  const count = tier === 'mobile' || tier === 'low' ? 60 : 160;
  const pos = new Float32Array(count * 3);
  const phase = new Float32Array(count);
  const size = bounds.max.clone().sub(bounds.min);
  const rand = (n: number): number => {
    const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return v - Math.floor(v);
  };
  for (let i = 0; i < count; i++) {
    pos[i * 3] = bounds.min.x + (0.1 + rand(i) * 0.8) * size.x;
    pos[i * 3 + 1] = bounds.min.y + (0.25 + rand(i + 500) * 0.6) * size.y;
    pos[i * 3 + 2] = bounds.min.z + (0.1 + rand(i + 900) * 0.8) * size.z;
    phase[i] = rand(i + 1300);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
  const material = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: { uTime: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geometry, material);
  points.name = 'fireflies';
  points.visible = false;
  points.frustumCulled = false;
  // Reduced motion: the fireflies glow in place.
  const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
  return {
    points,
    update(dt) {
      if (!still) material.uniforms['uTime']!.value += dt;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
