import { LIGHTING, LOOK, SHADOW_SOFTNESS } from '../style/palette.js';
import { defaultSunDirection, sunDirectionFromAngles } from './sky.js';
import type { Mood } from './mood.js';
import * as THREE from 'three';
import { tierProfile, type QualityTier } from '../quality.js';

/** Axis-aligned world bounds (m). */
export interface Bounds3 {
  min: THREE.Vector3;
  max: THREE.Vector3;
}

/** Orthographic shadow frustum in light space, plus the light placement. */
export interface ShadowFrustum {
  left: number;
  right: number;
  top: number;
  bottom: number;
  near: number;
  far: number;
  /** World position of the light (target is the bounds centre). */
  position: THREE.Vector3;
  target: THREE.Vector3;
}

/**
 * Fits an orthographic shadow frustum around `bounds` for light travelling
 * from `direction` (vector pointing from the scene towards the sun).
 */
export function fitShadowFrustum(bounds: Bounds3, direction: THREE.Vector3): ShadowFrustum {
  const centre = bounds.min.clone().add(bounds.max).multiplyScalar(0.5);
  const dir = direction.clone().normalize();
  const radius = bounds.max.clone().sub(bounds.min).length() / 2;
  const dist = radius * 2;
  const position = centre.clone().addScaledVector(dir, dist);
  // Bounding sphere gives a rotation-independent, conservative fit.
  return {
    left: -radius,
    right: radius,
    top: radius,
    bottom: -radius,
    near: Math.max(0.1, dist - radius),
    far: dist + radius,
    position,
    target: centre,
  };
}

/** How far shadow lookups move along the surface normal, metres, for a map `width` m across. */
export function shadowNormalBias(width: number, mapSize: number): number {
  return Math.max(0.05, (1.2 * width) / mapSize);
}

/** Lighting options. */
export interface LightingOptions {
  tier: QualityTier;
  /** World bounds of the terrain used to fit the shadow camera. */
  bounds: Bounds3;
  /** Distance haze colour (hex); defaults to the palette haze. */
  fogColor?: number;
  /** Direction towards the sun. */
  sunDirection?: THREE.Vector3;
}

/** Created lighting rig. */
export interface Lighting {
  group: THREE.Group;
  hemisphere: THREE.HemisphereLight;
  sun: THREE.DirectionalLight;
  /** Cool shadowless fill / rim light opposite the sun. */
  fill: THREE.DirectionalLight;
  fogColor: THREE.Color;
  /** Relights for a time of day (sun angle and colours, ambient, fill, fog). */
  setMood(mood: Mood): void;
  /** Applies distance haze (the sky dome is a separate mesh) to a scene. */
  applyTo(scene: THREE.Scene): void;
  dispose(): void;
}

/** Shadow map edge length by tier (0 = shadows off). */
export function shadowMapSize(tier: QualityTier): number {
  const p = tierProfile(tier);
  return p.shadows ? p.shadowMapSize : 0;
}

/** Creates hemisphere light and a shadow-casting sun fitted to the terrain bounds. */
export function createLighting(opts: LightingOptions): Lighting {
  const fogColor = new THREE.Color(opts.fogColor ?? LIGHTING.fogColor);
  const group = new THREE.Group();
  group.name = 'lighting';
  const hemisphere = new THREE.HemisphereLight(
    LIGHTING.hemiSkyColor,
    LIGHTING.hemiGroundColor,
    LIGHTING.hemiIntensity * LOOK.hemiScale,
  );
  const sun = new THREE.DirectionalLight(LIGHTING.sunColor, LIGHTING.sunIntensity * LOOK.sunScale);
  // Cool shadowless fill from the side opposite the sun: lifts the shadow side with sky blue and
  // rims silhouettes (warm sun / cool fill balance).
  const fill = new THREE.DirectionalLight(LOOK.fillColor, LOOK.fillIntensity);
  const sd = (opts.sunDirection ?? defaultSunDirection()).clone().normalize();
  placeFill(fill, sd);
  fill.name = 'cool-fill';
  const frustum = fitShadowFrustum(opts.bounds, opts.sunDirection ?? defaultSunDirection());
  sun.position.copy(frustum.position);
  sun.target.position.copy(frustum.target);
  const size = shadowMapSize(opts.tier);
  sun.castShadow = size > 0;
  if (size > 0) {
    const cam = sun.shadow.camera;
    cam.left = frustum.left;
    cam.right = frustum.right;
    cam.top = frustum.top;
    cam.bottom = frustum.bottom;
    cam.near = frustum.near;
    cam.far = frustum.far;
    cam.updateProjectionMatrix();
    sun.shadow.mapSize.set(size, size);
    sun.shadow.radius = SHADOW_SOFTNESS[opts.tier].radius;
    // Soft, coloured shadows: never let the sun contribution drop to nothing.
    sun.shadow.intensity = 0.8;
    sun.shadow.bias = -0.0005;
    // Scaled to the texel: a small map over the whole map otherwise stripes faceted slopes.
    sun.shadow.normalBias = shadowNormalBias(frustum.right - frustum.left, size);
  }
  group.add(hemisphere, sun, sun.target, fill);
  const fog = new THREE.Fog(fogColor, frustum.far * 1.5, frustum.far * 4);
  const rig = { hemisphere, sun, fill, fog, fogColor };
  return {
    group,
    hemisphere,
    sun,
    fill,
    fogColor,
    setMood: (mood) => relight(rig, opts.bounds, mood),
    applyTo(scene) {
      scene.background = null;
      scene.fog = fog;
    },
    dispose() {
      sun.shadow.dispose();
      hemisphere.dispose();
    },
  };
}

interface Rig {
  hemisphere: THREE.HemisphereLight;
  sun: THREE.DirectionalLight;
  fill: THREE.DirectionalLight;
  fog: THREE.Fog;
  fogColor: THREE.Color;
}

function placeFill(fill: THREE.DirectionalLight, sunDir: THREE.Vector3): void {
  fill.position.set(-sunDir.x, Math.max(0.25, sunDir.y * 0.6), -sunDir.z).multiplyScalar(40);
}

function relight(rig: Rig, bounds: Bounds3, mood: Mood): void {
  const dir = sunDirectionFromAngles(mood.sunElevationDeg, mood.sunAzimuthDeg);
  rig.sun.position.copy(fitShadowFrustum(bounds, dir).position);
  rig.sun.color.setHex(mood.sunColor);
  rig.sun.intensity = mood.sunIntensity * LOOK.sunScale;
  rig.sun.shadow.intensity = mood.shadowIntensity;
  rig.hemisphere.color.setHex(mood.hemiSky);
  rig.hemisphere.groundColor.setHex(mood.hemiGround);
  rig.hemisphere.intensity = mood.hemiIntensity * LOOK.hemiScale;
  rig.fill.color.setHex(mood.fillColor);
  rig.fill.intensity = mood.fillIntensity;
  placeFill(rig.fill, dir);
  rig.fogColor.setHex(mood.haze);
  rig.fog.color.setHex(mood.haze);
}
