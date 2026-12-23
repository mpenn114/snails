/**
 * The glistening trail snails leave behind: flat instanced patches dropped as they move, which
 * sparkle and dry away. View-only; reads positions.
 */

import * as THREE from 'three';
import type { RenderState } from '../render-loop.js';
import { snailViewsFromSnapshot } from '../snail-view.js';
import type { GroundSampler } from './ground-wave.js';

const CAP = 256;
/** Seconds a patch takes to dry. */
const LIFE = 14;
/** Metres moved before the next patch. */
const SPACING = 0.22;
/** A jump longer than this (teleport, respawn) leaves no patch. */
const MAX_STEP = 2;
const RADIUS = 0.3;

const VERT = `
attribute float born; uniform float uTime;
varying vec2 vUv; varying float vAge; varying vec3 vWorld;
void main(){
  vUv = position.xz; vAge = (uTime - born) / ${LIFE.toFixed(1)};
  vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const FRAG = `
uniform float uTime; varying vec2 vUv; varying float vAge; varying vec3 vWorld;
void main(){
  float edge = 1.0 - smoothstep(0.55, 1.0, length(vUv));
  float fade = 1.0 - smoothstep(0.5, 1.0, vAge);
  float n = fract(sin(dot(floor(vWorld.xz * 22.0), vec2(12.9898, 78.233))) * 43758.5453);
  float spark = step(0.93, n) * (0.5 + 0.5 * sin(uTime * 4.0 + n * 90.0));
  float a = edge * fade * (0.45 + spark * 0.55);
  if (a < 0.01) discard;
  gl_FragColor = vec4(mix(vec3(0.82, 0.96, 0.92), vec3(1.0), spark), a);
}`;

/** Trails behind every living snail on the ground. */
export class SlimeTrail {
  readonly mesh: THREE.InstancedMesh;
  private readonly born = new THREE.InstancedBufferAttribute(new Float32Array(CAP), 1);
  private readonly time = { value: 0 };
  private readonly last = new Map<string, { x: number; y: number; z: number }>();
  private readonly dummy = new THREE.Object3D();
  private next = 0;
  private used = 0;

  constructor(private readonly ground: GroundSampler) {
    const geometry = new THREE.CircleGeometry(1, 10).rotateX(-Math.PI / 2);
    geometry.setAttribute('born', this.born);
    const material = new THREE.ShaderMaterial({
      uniforms: { uTime: this.time },
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.mesh = new THREE.InstancedMesh(geometry, material, CAP);
    this.mesh.name = 'slime-trail';
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
  }

  /** Patches laid so far (up to the pool size). */
  get count(): number {
    return this.used;
  }

  /** Drops patches behind snails that moved, and ages the rest. */
  update(dt: number, state: RenderState | null): void {
    this.time.value += dt;
    if (!state?.snapshot) return;
    for (const s of snailViewsFromSnapshot(state.snapshot)) {
      const p = s.position;
      const from = this.last.get(s.id);
      const moved = from ? Math.hypot(p.x - from.x, p.z - from.z) : Infinity;
      if (from && moved < SPACING) continue;
      this.last.set(s.id, { x: p.x, y: p.y, z: p.z });
      if (s.alive && s.grounded !== false && moved < MAX_STEP) this.drop(p.x, p.y, p.z);
    }
  }

  private drop(x: number, y: number, z: number): void {
    const at = (dx: number, dz: number): number => this.ground(x + dx, z + dz, y + 0.4);
    const h = at(0, 0);
    if (y - h > 1.5) return;
    const normal = new THREE.Vector3(
      at(-RADIUS, 0) - at(RADIUS, 0),
      RADIUS * 2,
      at(0, -RADIUS) - at(0, RADIUS),
    ).normalize();
    this.dummy.position.set(x, h + 0.1, z);
    this.dummy.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, normal);
    this.dummy.scale.setScalar(RADIUS);
    this.dummy.updateMatrix();
    this.mesh.setMatrixAt(this.next, this.dummy.matrix);
    this.born.setX(this.next, this.time.value);
    this.born.needsUpdate = true;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.next = (this.next + 1) % CAP;
    this.used = Math.min(CAP, this.used + 1);
    this.mesh.count = this.used;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
    this.mesh.removeFromParent();
  }
}
