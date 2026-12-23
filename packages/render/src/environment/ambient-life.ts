/**
 * Cosmetic life around the island: butterflies, drifting petals, a pair of gulls and a distant
 * sailing boat. All fliers are one instanced draw call animated on the GPU; the boat is one more.
 */

import * as THREE from 'three';
import type { Bounds3 } from './lighting.js';

/** What an instance is; the vertex shader moves each kind its own way. */
const KIND = { butterfly: 0, petal: 1, gull: 2 } as const;

const VERT = `
attribute vec4 seed; attribute float kind; attribute vec3 tint;
uniform float uTime; uniform vec3 uMin; uniform vec3 uSize;
varying vec3 vTint;
void main(){
  vec3 p = position; vTint = tint; float t = uTime + seed.w * 60.0; vec3 at; float yaw;
  if (kind < 0.5) {
    at = uMin + uSize * seed.xyz;
    at += vec3(sin(t*0.37)*2.2 + sin(t*1.3)*0.4, sin(t*0.9)*0.7, cos(t*0.29)*2.2);
    yaw = atan(cos(t*0.37), -sin(t*0.29)); p.y += abs(p.x) * sin(t*14.0) * 1.3; p *= 0.22;
  } else if (kind < 1.5) {
    vec3 q = fract(seed.xyz + vec3(t*0.012, -t*0.025, t*0.006));
    at = uMin + uSize * q + vec3(sin(t*1.7)*0.5, 0.0, cos(t*1.1)*0.5);
    yaw = t * 1.9; p.y += p.x * sin(t*3.1) * 0.9; p *= 0.1;
  } else {
    float a = t * 0.11; vec3 c = uMin + uSize * vec3(0.5, 1.0, 0.5);
    float r = uSize.x * (0.55 + 0.25 * seed.x);
    at = c + vec3(cos(a) * r, 2.0 + seed.y * 4.0, sin(a) * r);
    yaw = -a; p.y += abs(p.x) * (0.25 + 0.35 * sin(t*2.3)); p *= 0.9;
  }
  float cs = cos(yaw), sn = sin(yaw);
  p.xz = mat2(cs, sn, -sn, cs) * p.xz;
  gl_Position = projectionMatrix * viewMatrix * vec4(at + p, 1.0);
}`;

const FRAG = `
varying vec3 vTint;
void main(){
  gl_FragColor = vec4(vTint, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const WINGS = [0, 0, 0.35, -1, 0, 0.6, -0.8, 0, -0.5, 0, 0, 0.35, 0.8, 0, -0.5, 1, 0, 0.6];
const BUTTERFLY_TINTS = [0xffd34d, 0xff8fc7, 0x8fd8ff, 0xfff3d6];

function fliers(counts: readonly [number, number, number], random: () => number) {
  const total = counts[0] + counts[1] + counts[2];
  const g = new THREE.InstancedBufferGeometry();
  g.instanceCount = total;
  g.setAttribute('position', new THREE.Float32BufferAttribute(WINGS, 3));
  const seed = new Float32Array(total * 4);
  const kind = new Float32Array(total);
  const tint = new Float32Array(total * 3);
  const c = new THREE.Color();
  for (let i = 0; i < total; i++) {
    const k = i < counts[0] ? KIND.butterfly : i < counts[0] + counts[1] ? KIND.petal : KIND.gull;
    kind[i] = k;
    seed.set([random(), random(), random(), random()], i * 4);
    const hex =
      k === KIND.butterfly ? BUTTERFLY_TINTS[i % 4]! : k === KIND.petal ? 0xffc4dc : 0xf4f7fb;
    c.setHex(hex).toArray(tint, i * 3);
  }
  g.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 4));
  g.setAttribute('kind', new THREE.InstancedBufferAttribute(kind, 1));
  g.setAttribute('tint', new THREE.InstancedBufferAttribute(tint, 3));
  return g;
}

/** Hull, mast and sail as one vertex-coloured mesh, a couple of metres long. */
function boatGeometry(): THREE.BufferGeometry {
  const tris: [number, number[]][] = [
    [0x8a3d2c, [-2, 0.6, 0, 2.4, 0.6, 0, 1.4, 0, 0]],
    [0x8a3d2c, [-2, 0.6, 0, 1.4, 0, 0, -1.4, 0, 0]],
    [0xfff1d8, [0.1, 1, 0, 0.1, 4.4, 0, -1.8, 1, 0]],
    [0xff8a3d, [0.35, 1.1, 0, 0.35, 3.6, 0, 1.7, 1.1, 0]],
  ];
  const pos: number[] = [];
  const col: number[] = [];
  const c = new THREE.Color();
  for (const [hex, p] of tris) {
    pos.push(...p);
    for (let i = 0; i < 3; i++) col.push(...c.setHex(hex).toArray());
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

/** Options for {@link AmbientLife}. */
export interface AmbientOptions {
  bounds: Bounds3;
  waterLevel: number;
  /** Tier particle scale. */
  quality: number;
  /** Reduced motion: no fliers, and the boat stays put. */
  still?: boolean;
  random?: () => number;
}

/** Butterflies, petals, gulls and a boat. */
export class AmbientLife {
  readonly group = new THREE.Group();
  private time = 0;
  private readonly uniforms: { [name: string]: THREE.IUniform };
  private readonly boat: THREE.Mesh;
  private readonly disposables: { dispose(): void }[] = [];

  constructor(private readonly opts: AmbientOptions) {
    const { bounds, waterLevel, quality, random = Math.random } = opts;
    const size = bounds.max.clone().sub(bounds.min);
    this.uniforms = {
      uTime: { value: 0 },
      uMin: { value: new THREE.Vector3(bounds.min.x, waterLevel + 4, bounds.min.z) },
      uSize: { value: new THREE.Vector3(size.x, Math.max(4, size.y * 0.5), size.z) },
    };
    const material = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: VERT,
      fragmentShader: FRAG,
      side: THREE.DoubleSide,
    });
    const n = (base: number): number => Math.round(base * (0.35 + 0.65 * quality));
    const geometry = fliers([n(16), n(70), 2], random);
    const swarm = new THREE.Mesh(geometry, material);
    swarm.frustumCulled = false;
    swarm.visible = !opts.still;
    const boatMaterial = new THREE.MeshBasicMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
    });
    this.boat = new THREE.Mesh(boatGeometry(), boatMaterial);
    this.disposables.push(geometry, material, this.boat.geometry, boatMaterial);
    this.group.name = 'ambient-life';
    this.group.add(swarm, this.boat);
    this.update(0);
  }

  /** Advances the fliers and sails the boat along a slow circle offshore. */
  update(dt: number): void {
    if (!this.opts.still) this.time += dt;
    this.uniforms['uTime']!.value = this.time;
    const { min, max } = this.opts.bounds;
    const a = 2.2 + this.time * 0.006;
    const r = (max.x - min.x) * 1.1;
    this.boat.position.set(
      (min.x + max.x) / 2 + Math.cos(a) * r,
      this.opts.waterLevel - 0.25 + Math.sin(this.time * 1.1) * 0.12,
      (min.z + max.z) / 2 - Math.abs(Math.sin(a)) * r,
    );
    this.boat.rotation.set(0, Math.PI / 2 - a, Math.sin(this.time * 0.8) * 0.05);
  }

  dispose(): void {
    for (const d of this.disposables) d.dispose();
    this.group.removeFromParent();
  }
}
