import * as THREE from 'three';
import type { QualityTier } from '../quality.js';
import { LIGHTING } from '../style/palette.js';
import { MOODS, type Mood } from './mood.js';
import { SKY_FRAG, SKY_VERT } from './sky-shader.js';
import {
  CLOUD_ELEVATION,
  GARDEN_ELEVATION,
  paintClouds,
  paintGarden,
  rasterTexture,
} from './sky-textures.js';

/** Radius of the sky dome (m); must stay inside the smallest camera far plane. */
export const SKY_RADIUS = 200;

/** Cloud drift speed in radians per second around the vertical axis. */
export const CLOUD_DRIFT_RAD_PER_S = 0.006;

/** Unit vector from the scene towards the sun (azimuth clockwise from +Z towards +X). */
export function sunDirectionFromAngles(elevationDeg: number, azimuthDeg: number): THREE.Vector3 {
  const el = (elevationDeg * Math.PI) / 180;
  const az = (azimuthDeg * Math.PI) / 180;
  return new THREE.Vector3(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az));
}

/** The art-direction sun direction (LIGHTING elevation/azimuth). */
export function defaultSunDirection(): THREE.Vector3 {
  return sunDirectionFromAngles(LIGHTING.sunElevationDeg, LIGHTING.sunAzimuthDeg);
}

/** Sky configuration derived from the quality tier. */
export interface SkyConfig {
  /** Width in texels of the painted cloud and garden textures. */
  textureWidth: number;
}

/** Every tier gets clouds and silhouettes; the lower ones at half the texture resolution. */
export function skyConfig(tier: QualityTier): SkyConfig {
  return { textureWidth: tier === 'high' || tier === 'medium' ? 2048 : 1024 };
}

/** Options for the sky builder. */
export interface SkyOptions {
  tier: QualityTier;
}

/** A sky dome that follows the camera. */
export interface Sky {
  group: THREE.Group;
  dome: THREE.Mesh;
  material: THREE.ShaderMaterial;
  /** Recolours the sky for a time of day. */
  setMood(mood: Mood): void;
  /** Drifts clouds; a fixed dt (shot mode) keeps captures deterministic. */
  update(dt: number): void;
  dispose(): void;
}

function createUniforms(width: number): Record<string, THREE.IUniform> {
  const colour = (): THREE.IUniform => ({ value: new THREE.Color() });
  return {
    uTop: colour(),
    uMid: colour(),
    uWarm: colour(),
    uHaze: colour(),
    uSunColor: colour(),
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uCloudLit: colour(),
    uCloudShade: colour(),
    uSil: colour(),
    uStars: { value: 0 },
    uDrift: { value: 0 },
    uClouds: { value: rasterTexture(paintClouds(width, width * 0.16)) },
    uGarden: { value: rasterTexture(paintGarden(width, width / 16)) },
    uRanges: {
      value: new THREE.Vector4(
        CLOUD_ELEVATION.min,
        CLOUD_ELEVATION.max,
        GARDEN_ELEVATION.min,
        GARDEN_ELEVATION.max,
      ),
    },
  };
}

function applyMood(u: Record<string, THREE.IUniform>, mood: Mood): void {
  const colours: [string, number][] = [
    ['uTop', mood.skyTop],
    ['uMid', mood.skyMid],
    ['uWarm', mood.skyWarm],
    ['uHaze', mood.haze],
    ['uSunColor', mood.sunColor],
    ['uCloudLit', mood.cloudLit],
    ['uCloudShade', mood.cloudShade],
    ['uSil', mood.silhouette],
  ];
  for (const [name, hex] of colours) (u[name]!.value as THREE.Color).setHex(hex);
  (u['uSunDir']!.value as THREE.Vector3).copy(
    sunDirectionFromAngles(mood.sunElevationDeg, mood.sunAzimuthDeg),
  );
  u['uStars']!.value = mood.stars;
}

/** Builds the sky dome (gradient, sun, clouds, horizon silhouettes). Unaffected by fog. */
export function createSky(opts: SkyOptions): Sky {
  const group = new THREE.Group();
  group.name = 'sky';
  const uniforms = createUniforms(skyConfig(opts.tier).textureWidth);
  applyMood(uniforms, MOODS.noon);
  const material = new THREE.ShaderMaterial({
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    fog: false,
    uniforms,
  });
  const geometry = new THREE.SphereGeometry(SKY_RADIUS, 24, 16);
  const dome = new THREE.Mesh(geometry, material);
  dome.name = 'sky-dome';
  dome.renderOrder = -1000;
  dome.frustumCulled = false;
  group.add(dome);
  // Follow the camera so the sky never parallaxes.
  group.onBeforeRender = (_r, _s, camera) => group.position.copy(camera.position);
  dome.onBeforeRender = (_r, _s, camera) => group.position.copy(camera.position);
  return {
    group,
    dome,
    material,
    setMood: (mood) => applyMood(uniforms, mood),
    update(dt) {
      const turns = uniforms['uDrift']!.value as number;
      uniforms['uDrift']!.value = (turns + (dt * CLOUD_DRIFT_RAD_PER_S) / (Math.PI * 2)) % 1;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      (uniforms['uClouds']!.value as THREE.Texture).dispose();
      (uniforms['uGarden']!.value as THREE.Texture).dispose();
    },
  };
}
