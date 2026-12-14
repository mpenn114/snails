import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { QualityTier } from '../quality.js';
import { LIGHTING, PALETTE } from '../style/palette.js';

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
  /** Number of drifting cloud clusters (0 = none). */
  clouds: number;
  /** Puffs merged into each cluster (more = fuller, still one draw call per cluster). */
  puffsPerCloud: number;
}

/**
 * High gets full layered clusters, Medium a sparse single batch, Low and Mobile keep only the
 * (very cheap) gradient, haze and sun glow.
 */
export function skyConfig(tier: QualityTier): SkyConfig {
  switch (tier) {
    case 'high':
      return { clouds: 14, puffsPerCloud: 6 };
    case 'medium':
      return { clouds: 6, puffsPerCloud: 4 };
    default:
      return { clouds: 0, puffsPerCloud: 0 };
  }
}

/** Options for the sky builder. */
export interface SkyOptions {
  tier: QualityTier;
  /** Direction towards the sun (defaults to the art-direction sun). */
  sunDirection?: THREE.Vector3;
}

/** A sky dome that follows the camera. */
export interface Sky {
  group: THREE.Group;
  dome: THREE.Mesh;
  /** Cloud meshes (empty off the High tier). */
  clouds: THREE.Mesh[];
  /** Drifts clouds; a fixed dt (shot mode) keeps captures deterministic. */
  update(dt: number): void;
  dispose(): void;
}

const VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

// The dome skips tone mapping on purpose: its horizon band must equal the (post-tonemap) scene
// fog colour exactly, so the sea fades into the sky with no visible seam.
const FRAG = /* glsl */ `
uniform vec3 uTop;
uniform vec3 uMid;
uniform vec3 uWarm;
uniform vec3 uHaze;
uniform vec3 uSunColor;
uniform vec3 uSunDir;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float h = max(d.y, 0.0);
  // Azimuthal closeness to the sun (1 = towards the sun, 0 = away), ignoring elevation.
  vec2 dxz = normalize(d.xz + 1e-5);
  vec2 sxz = normalize(uSunDir.xz + 1e-5);
  float side = dot(dxz, sxz) * 0.5 + 0.5;
  // Zenith -> mid-sky blue, with a warm band hugging the horizon on the sun side.
  vec3 col = mix(uMid, uTop, smoothstep(0.06, 0.6, h));
  // Thinner warm band, mostly on the sun side, so blue shows through low in the sky.
  vec3 band = mix(uMid, uWarm, side * side * 0.45);
  col = mix(band, col, smoothstep(0.0, 0.13, h));
  // Pure haze at and below the horizon (matches scene fog), easing quickly into the sky above it.
  col = mix(uHaze, col, smoothstep(0.0, 0.1, h) * 0.5 + smoothstep(0.0, 0.16, h) * 0.5);
  float s = max(dot(d, uSunDir), 0.0);
  float glow = pow(s, 5.0) * 0.28 + pow(s, 28.0) * 0.4;
  col = mix(col, uSunColor, glow * (1.0 - 0.6 * smoothstep(0.0, 0.1, -d.y)));
  col = mix(col, vec3(1.0, 0.97, 0.88), smoothstep(0.9965, 0.9985, s) * 0.9);
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

const CLOUD_VERT = /* glsl */ `
varying vec3 vWorld;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

// Stylised flat-shaded puffs: warm lit tops, cool shaded undersides, silver rim towards the sun,
// fading into the haze colour near the horizon so clouds never end in a hard edge.
const CLOUD_FRAG = /* glsl */ `
uniform vec3 uLit;
uniform vec3 uShade;
uniform vec3 uHaze;
uniform vec3 uSunDir;
uniform vec3 uCenter;
uniform float uOpacity;
varying vec3 vWorld;
void main() {
  vec3 n = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
  vec3 outward = normalize(vWorld - uCenter);
  if (dot(n, outward) < 0.0) n = -n;
  float l = clamp(dot(n, uSunDir) * 0.5 + 0.5, 0.0, 1.0);
  float band = floor(l * 3.0 + 0.5) / 3.0;
  vec3 col = mix(uShade, uLit, band);
  float elev = clamp(normalize(vWorld).y, 0.0, 1.0);
  float fade = smoothstep(0.02, 0.2, elev);
  col = mix(uHaze, col, 0.55 + 0.45 * fade);
  gl_FragColor = vec4(col, uOpacity * fade);
  #include <colorspace_fragment>
}`;

interface CloudLayer {
  /** Elevation range (radians) of the cluster centres. */
  minEl: number;
  maxEl: number;
  /** Cluster size multiplier and flattening. */
  size: number;
  flatten: number;
  /** Drift speed multiplier (far/high layers move slower). */
  speed: number;
  opacity: number;
}

const LAYERS: CloudLayer[] = [
  { minEl: 0.07, maxEl: 0.3, size: 1.0, flatten: 0.42, speed: 1.0, opacity: 0.96 },
  { minEl: 0.32, maxEl: 0.62, size: 0.7, flatten: 0.3, speed: 0.6, opacity: 0.82 },
];

/** Deterministic pseudo-random in [0, 1). */
function rand(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function placeCloud(cloud: THREE.Mesh, dt: number): void {
  const speed = cloud.userData['speed'] as number;
  const az = (cloud.userData['azimuth'] as number) + dt * CLOUD_DRIFT_RAD_PER_S * speed;
  const el = cloud.userData['elevation'] as number;
  cloud.userData['azimuth'] = az;
  const r = SKY_RADIUS * 0.8;
  cloud.position.set(
    Math.sin(az) * Math.cos(el) * r,
    Math.sin(el) * r,
    Math.cos(az) * Math.cos(el) * r,
  );
  cloud.rotation.y = az;
  const m = cloud.material as THREE.ShaderMaterial;
  (m.uniforms['uCenter']!.value as THREE.Vector3).copy(cloud.position);
}

/** One merged cluster of overlapping low-poly puffs, flat base, wider than tall. */
function buildClusterGeometry(puffs: number, seed: number, layer: CloudLayer): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let p = 0; p < puffs; p++) {
    const t = puffs === 1 ? 0.5 : p / (puffs - 1);
    const r = (4.5 + rand(seed + p * 3.1) * 4.5) * layer.size * (1 - Math.abs(t - 0.5) * 0.7);
    const g = new THREE.IcosahedronGeometry(1, 1).toNonIndexed();
    g.scale(r * 1.5, r * layer.flatten * 2.2, r);
    g.translate(
      (t - 0.5) * 30 * layer.size,
      r * layer.flatten * 0.8 + rand(seed + p * 7.7) * 2.2,
      (rand(seed + p * 5.3) - 0.5) * 6,
    );
    parts.push(g);
  }
  const merged = mergeGeometries(parts, false) ?? parts[0]!;
  for (const g of parts) if (g !== merged) g.dispose();
  return merged;
}

interface CloudSet {
  meshes: THREE.Mesh[];
  dispose(): void;
}

function createClouds(cfg: SkyConfig, sun: THREE.Vector3): CloudSet {
  const meshes: THREE.Mesh[] = [];
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.ShaderMaterial[] = [];
  const lit = new THREE.Color(PALETTE.uiPaper);
  const shade = new THREE.Color(0xc4d3e6);
  const haze = new THREE.Color(LIGHTING.fogColor);
  for (let i = 0; i < cfg.clouds; i++) {
    const layer = LAYERS[i % LAYERS.length]!;
    const geo = buildClusterGeometry(cfg.puffsPerCloud, i * 13.37, layer);
    geos.push(geo);
    const mat = new THREE.ShaderMaterial({
      vertexShader: CLOUD_VERT,
      fragmentShader: CLOUD_FRAG,
      transparent: true,
      depthWrite: false,
      fog: false,
      uniforms: {
        uLit: { value: lit },
        uShade: { value: shade },
        uHaze: { value: haze },
        uSunDir: { value: sun },
        uCenter: { value: new THREE.Vector3() },
        uOpacity: { value: layer.opacity },
      },
    });
    mats.push(mat);
    const cloud = new THREE.Mesh(geo, mat);
    cloud.name = 'sky-cloud';
    cloud.userData['azimuth'] = (i / cfg.clouds) * Math.PI * 2 + rand(i + 0.5) * 0.4;
    cloud.userData['elevation'] = layer.minEl + rand(i * 2.3 + 1) * (layer.maxEl - layer.minEl);
    cloud.userData['speed'] = layer.speed;
    cloud.frustumCulled = false;
    placeCloud(cloud, 0);
    meshes.push(cloud);
  }
  return {
    meshes,
    dispose() {
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
    },
  };
}

/** Builds the gradient sky dome (plus layered flat-shaded low-poly clouds on High/Medium). Unaffected by fog. */
export function createSky(opts: SkyOptions): Sky {
  const sun = (opts.sunDirection ?? defaultSunDirection()).clone().normalize();
  const group = new THREE.Group();
  group.name = 'sky';
  const material = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    fog: false,
    uniforms: {
      uTop: { value: new THREE.Color(PALETTE.skyTop) },
      uMid: { value: new THREE.Color(PALETTE.skyMid) },
      uWarm: { value: new THREE.Color(PALETTE.skyHorizon) },
      uHaze: { value: new THREE.Color(LIGHTING.fogColor) },
      uSunColor: { value: new THREE.Color(LIGHTING.sunColor) },
      uSunDir: { value: sun },
    },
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

  const cloudSet = createClouds(skyConfig(opts.tier), sun);
  const clouds = cloudSet.meshes;
  for (const c of clouds) group.add(c);
  return {
    group,
    dome,
    clouds,
    update(dt) {
      for (const c of clouds) placeCloud(c, dt);
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      cloudSet.dispose();
    },
  };
}
