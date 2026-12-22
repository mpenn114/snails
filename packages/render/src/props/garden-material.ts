/** Toon materials for code-built scenery: wind sway for foliage, dithered fade for big props. */
import * as THREE from 'three';
import type { QualityTier } from '../quality.js';
import { createToonMaterial } from '../style/materials.js';

/** Shared wind clock (seconds); stays at zero under reduced motion. */
export interface WindClock {
  value: number;
}

/** Options for {@link createGardenMaterial}. */
export interface GardenMaterialOptions {
  tier?: QualityTier;
  wind: WindClock;
  /** Horizontal sway (m) at 1 m height; 0 for rigid props. */
  sway: number;
  /** Adds the per-instance `aFade` attribute (0 solid, 1 mostly dithered away). */
  fade?: boolean;
  /** Self-illumination 0..1 of the vertex colour (glowing mushrooms, crystals). */
  glow?: number;
}

const SWAY = /* glsl */ `
#include <begin_vertex>
#ifdef USE_INSTANCING
{
  vec3 root = instanceMatrix[3].xyz;
  float phase = root.x * 0.45 + root.z * 0.3;
  float gust = 0.65 + 0.35 * sin(uTime * 0.6 - root.x * 0.12 - root.z * 0.08);
  float bend = max(transformed.y, 0.0);
  transformed.x += sin(uTime * 2.1 + phase) * uSway * gust * bend * min(bend, 1.0) * 2.0;
  transformed.z += cos(uTime * 1.6 + phase * 1.4) * uSway * gust * bend * min(bend, 1.0);
}
#endif
`;

const DITHER = /* glsl */ `
if (vFade > 0.001) {
  // Interleaved gradient noise: an even, fine grain instead of a visible dot lattice.
  float d = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  if (d < vFade * 0.82) discard;
}
#include <dithering_fragment>
`;

/** Creates a vertex-coloured toon material with the requested vertex and fragment patches. */
export function createGardenMaterial(o: GardenMaterialOptions): THREE.MeshToonMaterial {
  const m = createToonMaterial({
    color: 0xffffff,
    vertexColors: true,
    soft: true,
    ...(o.tier ? { tier: o.tier } : {}),
  });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = o.wind;
    shader.uniforms.uSway = { value: o.sway };
    shader.vertexShader = shader.vertexShader.replace(
      '#include <common>',
      `#include <common>\nuniform float uTime;\nuniform float uSway;\n${o.fade ? 'attribute float aFade;\nvarying float vFade;' : ''}`,
    );
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', SWAY);
    if (o.fade) {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <project_vertex>',
        '#include <project_vertex>\nvFade = aFade;',
      );
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vFade;')
        .replace('#include <dithering_fragment>', DITHER);
    }
    if (o.glow) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * ${o.glow.toFixed(2)};`,
      );
    }
  };
  m.customProgramCacheKey = () => `garden-${o.fade ? 1 : 0}-${o.glow ?? 0}`;
  return m;
}
