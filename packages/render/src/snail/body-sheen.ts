import * as THREE from 'three';
import type { QualityTier } from '../quality.js';
import { LOOK } from '../style/palette.js';

/** Per-tier feature set of the snail skin finish (cheaper paths on lower tiers). */
export interface SkinFinish {
  /** Wet specular highlight from the sun plus a fresnel sheen. */
  sheen: boolean;
  /** Procedural speckle and belly-to-back tint. */
  speckle: boolean;
  /** Sheen strength 0..1. */
  strength: number;
}

/** High: everything. Medium: sheen without speckle. Low/mobile: unchanged plain skin. */
export function skinFinishForTier(tier: QualityTier): SkinFinish {
  if (tier === 'high') return { sheen: true, speckle: true, strength: 1 };
  if (tier === 'medium') return { sheen: true, speckle: false, strength: 0.8 };
  return { sheen: false, speckle: false, strength: 0 };
}

/** Pure speckle mask in 0..1 (hash-like sines, cheap, matches the shader intent). */
export function speckleMask(x: number, y: number, z: number): number {
  const v =
    Math.sin(x * 97.1 + y * 41.3) * Math.sin(z * 83.7 - y * 57.9) * Math.sin(x * 29 + z * 31);
  return Math.max(0, (v - 0.55) / 0.45);
}

const HEAD = /* glsl */ `
varying vec3 vSkinPos;
`;

const FRAG = /* glsl */ `
{
  vec3 n = normalize(normal);
  vec3 v = normalize(vViewPosition);
  float fres = pow(1.0 - saturate(dot(n, v)), 2.5);
  vec3 sheen = vec3(0.0);
  #if NUM_DIR_LIGHTS > 0
  vec3 l = normalize(directionalLights[0].direction);
  vec3 h = normalize(l + v);
  float spec = pow(saturate(dot(n, h)), 38.0);
  // Toon-hard highlight with a soft shoulder, only on the sun side.
  sheen += uSheenColor * smoothstep(0.25, 0.5, spec) * 1.0 * saturate(dot(n, l) * 3.0);
  #endif
  sheen += uSheenColor * fres * 0.3;
  outgoingLight += sheen * uSheen;
  #ifdef SKIN_SPECKLE
  float sp = sin(vSkinPos.x * 97.1 + vSkinPos.y * 41.3) * sin(vSkinPos.z * 83.7 - vSkinPos.y * 57.9)
    * sin(vSkinPos.x * 29.0 + vSkinPos.z * 31.0);
  float dots = saturate((sp - 0.4) / 0.4);
  outgoingLight *= 1.0 - 0.16 * dots * smoothstep(0.1, 0.5, vSkinPos.y)
    * (1.0 - smoothstep(-0.1, 0.2, vSkinPos.x));
  // Subsurface-style warmth where the skin turns away from the light.
  outgoingLight += diffuseColor.rgb * vec3(0.3, 0.12, 0.0) * fres;
  #endif
}
#include <opaque_fragment>`;

/**
 * Adds the wet-skin finish to a toon material: sun specular + fresnel sheen (and on `high`
 * speckle and warm translucency). Chains any existing `onBeforeCompile` (the toon rim patch).
 */
export function applySkinFinish(material: THREE.MeshToonMaterial, finish: SkinFinish): void {
  if (!finish.sheen) return;
  const prev = material.onBeforeCompile.bind(material);
  const prevKey = material.customProgramCacheKey.bind(material);
  material.onBeforeCompile = (shader, renderer) => {
    prev(shader, renderer);
    shader.uniforms.uSheen = { value: finish.strength };
    shader.uniforms.uSheenColor = { value: new THREE.Color(LOOK.skinSheenColor) };
    const def = finish.speckle ? '#define SKIN_SPECKLE\n' : '';
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${HEAD}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSkinPos = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\n${def}${HEAD}uniform float uSheen;\nuniform vec3 uSheenColor;`,
      )
      .replace('#include <opaque_fragment>', FRAG);
  };
  material.customProgramCacheKey = () => `${prevKey()}-skin-${finish.speckle ? 'sp' : 'ns'}`;
}
