/**
 * The snail body material: wet toon skin plus a cheap vertex deform that turns, tucks and tilts
 * the head (blended into the neck) and rolls a peristaltic wave along the foot skirt.
 */
import * as THREE from 'three';
import type { QualityTier } from '../quality.js';
import { createToonMaterial } from '../style/materials.js';
import { HEAD_PIVOT } from './body-shape.js';
import { applySkinFinish, skinFinishForTier } from './body-sheen.js';

/** Live deform uniforms of one snail's body. */
export interface BodyUniforms {
  /** Head rotation (row-major via Matrix3). */
  uHeadRot: { value: THREE.Matrix3 };
  /** Head offset in body space. */
  uHeadOff: { value: THREE.Vector3 };
  /** Crawl wave phase (radians). */
  uWavePhase: { value: number };
  /** Crawl wave amplitude (m). */
  uWaveAmp: { value: number };
  /** Terrain bend of the foot: tail, nose, +Z side, -Z side (m). */
  uSeat: { value: THREE.Vector4 };
}

/** Rest uniforms. */
export function makeBodyUniforms(): BodyUniforms {
  return {
    uHeadRot: { value: new THREE.Matrix3() },
    uHeadOff: { value: new THREE.Vector3() },
    uWavePhase: { value: 0 },
    uWaveAmp: { value: 0 },
    uSeat: { value: new THREE.Vector4() },
  };
}

const [PX, PY, PZ] = HEAD_PIVOT;

const DECL = /* glsl */ `
uniform mat3 uHeadRot;
uniform vec3 uHeadOff;
uniform float uWavePhase;
uniform float uWaveAmp;
uniform vec4 uSeat;
float headWeight(vec3 p) {
  return smoothstep(0.12, 0.55, p.x) * smoothstep(0.14, 0.45, p.y);
}
`;

const NORMAL = /* glsl */ `
#include <beginnormal_vertex>
objectNormal = normalize(mix(objectNormal, uHeadRot * objectNormal, headWeight(position)));
`;

const VERTEX = /* glsl */ `
#include <begin_vertex>
{
  vec3 pivot = vec3(${PX.toFixed(3)}, ${PY.toFixed(3)}, ${PZ.toFixed(3)});
  float w = headWeight(position);
  transformed = mix(transformed, pivot + uHeadRot * (transformed - pivot) + uHeadOff, w);
  float skirt = 1.0 - smoothstep(0.02, 0.2, position.y);
  float wave = sin(position.x * 13.0 + uWavePhase);
  transformed.z *= 1.0 + skirt * uWaveAmp * 1.3 * wave;
  transformed.y += skirt * uWaveAmp * 0.45 * max(wave, 0.0) * step(0.005, position.y);
  float along = position.x < 0.0
    ? uSeat.x * smoothstep(0.0, 0.8, -position.x)
    : uSeat.y * smoothstep(0.0, 0.72, position.x);
  float across = (position.z > 0.0 ? uSeat.z : uSeat.w) * smoothstep(0.0, 0.38, abs(position.z));
  transformed.y += (along + across) * (1.0 - smoothstep(0.05, 0.5, position.y));
}
`;

/** Creates a per-snail body material sharing one shader program per tier. */
export function createBodyMaterial(
  tier: QualityTier,
  uniforms: BodyUniforms,
): THREE.MeshToonMaterial {
  const material = createToonMaterial({
    color: 0xffffff,
    vertexColors: true,
    rim: 0.45,
    soft: true,
    tier,
  });
  applySkinFinish(material, skinFinishForTier(tier));
  const prev = material.onBeforeCompile.bind(material);
  const prevKey = material.customProgramCacheKey.bind(material);
  material.onBeforeCompile = (shader, renderer) => {
    prev(shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${DECL}`)
      .replace('#include <beginnormal_vertex>', NORMAL)
      .replace('#include <begin_vertex>', VERTEX);
  };
  material.customProgramCacheKey = () => `${prevKey()}-deform`;
  material.userData.uniforms = uniforms;
  return material;
}
