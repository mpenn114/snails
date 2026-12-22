import * as THREE from 'three';
import { CLOUD_FRAG, CLOUD_VERT } from './cloud-shader.js';
import { createNoiseTexture } from './vfx-noise.js';

/** Shading of a puff: lumpy toon smoke, burning gas or soft mist. */
export const PUFF_KIND = { smoke: 0, fire: 1, mist: 2 } as const;

/** One puff to emit. */
export interface PuffSpec {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** Radius in metres at birth and after growing. */
  from: number;
  to: number;
  /** Seconds to wait before appearing. */
  delay?: number;
  life: number;
  /** Per-second velocity damping. */
  drag: number;
  /** Metres per second squared pulling down (negative rises). */
  gravity: number;
  /** sRGB hex. */
  colour: number;
  /** Colour blended towards over life (default `colour`). */
  colourEnd?: number;
  alpha: number;
  kind: number;
  /** Heat at birth (fire temperature, or glow under smoke). */
  heat?: number;
  /** Normalised age at which noise erosion starts eating the puff. */
  erodeFrom?: number;
  /** Ground height the puff fades into. */
  floorY?: number;
  /** Vertical stretch (columns); default 1. */
  stretch?: number;
}

interface Puff extends Required<PuffSpec> {
  age: number;
  seed: number;
  rot: number;
  alive: boolean;
}

const A = new THREE.Color();
const B = new THREE.Color();

function blank(): Puff {
  return {
    ...{ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, from: 0, to: 0, delay: 0, life: 0 },
    ...{ drag: 0, gravity: 0, colour: 0, colourEnd: 0, alpha: 0, kind: 0, heat: 0 },
    ...{ erodeFrom: 0.5, floorY: -1e4, stretch: 1, age: 0, seed: 0, rot: 0, alive: false },
  };
}

/** A depth-sorted pool of noisy cloud billboards drawn in one call. */
export class CloudPuffs {
  /** The mesh to add to the scene. */
  readonly mesh: THREE.Mesh;
  private readonly puffs: Puff[];
  private readonly geometry = new THREE.InstancedBufferGeometry();
  private readonly material: THREE.ShaderMaterial;
  private readonly noise = createNoiseTexture();
  private readonly offset: THREE.InstancedBufferAttribute;
  private readonly shape: THREE.InstancedBufferAttribute;
  private readonly colour: THREE.InstancedBufferAttribute;
  private readonly look: THREE.InstancedBufferAttribute;
  private readonly eye = new THREE.Vector3(0, 1e4, 0);
  private readonly order: Puff[] = [];
  private cursor = 0;

  /** Creates `capacity` slots. */
  constructor(capacity: number) {
    const n = Math.max(1, Math.floor(capacity));
    this.puffs = Array.from({ length: n }, blank);
    const quad = new THREE.PlaneGeometry(1, 1);
    this.geometry.index = quad.index;
    this.geometry.setAttribute('position', quad.getAttribute('position'));
    const dyn = (name: string, items: number): THREE.InstancedBufferAttribute => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(n * items), items);
      a.setUsage(THREE.DynamicDrawUsage);
      this.geometry.setAttribute(name, a);
      return a;
    };
    this.offset = dyn('aOffset', 3);
    this.shape = dyn('aShape', 4);
    this.colour = dyn('aColour', 4);
    this.look = dyn('aLook', 4);
    this.geometry.instanceCount = 0;
    this.material = new THREE.ShaderMaterial({
      vertexShader: CLOUD_VERT,
      fragmentShader: CLOUD_FRAG,
      uniforms: { uNoise: { value: this.noise } },
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.name = 'cloud-puffs';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 10;
    this.mesh.visible = false;
    this.mesh.onBeforeRender = (_r, _s, camera) => {
      this.eye.setFromMatrixPosition(camera.matrixWorld);
    };
  }

  /** Number of live puffs (including delayed ones). */
  get live(): number {
    let n = 0;
    for (const p of this.puffs) if (p.alive) n++;
    return n;
  }

  /** Emits into the oldest ring slot. `seed` in [0,1) varies the silhouette. */
  emit(spec: PuffSpec, seed: number): void {
    const p = this.puffs[this.cursor] as Puff;
    this.cursor = (this.cursor + 1) % this.puffs.length;
    Object.assign(p, blank(), spec, {
      colourEnd: spec.colourEnd ?? spec.colour,
      seed,
      rot: seed * 6.283,
      alive: true,
    });
  }

  /** Steps the simulation and uploads the puffs back to front. */
  advance(dt: number): void {
    this.order.length = 0;
    for (const p of this.puffs) {
      if (!p.alive) continue;
      // Time past the delay counts towards the age, so a long step cannot strand a puff.
      let step = dt;
      if (p.delay > 0) {
        p.delay -= dt;
        if (p.delay > 0) continue;
        step = -p.delay;
      }
      p.age += step;
      if (p.age >= p.life) {
        p.alive = false;
        continue;
      }
      const damp = Math.max(0, 1 - p.drag * step);
      p.vx *= damp;
      p.vz *= damp;
      p.vy = p.vy * damp - p.gravity * step;
      p.x += p.vx * step;
      p.y += p.vy * step;
      p.z += p.vz * step;
      this.order.push(p);
    }
    const e = this.eye;
    const d = (p: Puff): number => (p.x - e.x) ** 2 + (p.y - e.y) ** 2 + (p.z - e.z) ** 2;
    this.order.sort((a, b) => d(b) - d(a));
    this.write();
  }

  /** Frees GPU resources and detaches the mesh. */
  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
    this.noise.dispose();
    this.mesh.removeFromParent();
  }

  private write(): void {
    const n = this.order.length;
    for (let i = 0; i < n; i++) {
      const p = this.order[i] as Puff;
      const t = p.age / p.life;
      const grow = 1 - (1 - t) ** 4;
      const size = p.from + (p.to - p.from) * (grow * 0.82 + t * 0.18);
      const erode = Math.max(0, (t - p.erodeFrom) / (1 - p.erodeFrom));
      A.set(p.colour).lerp(B.set(p.colourEnd), t);
      this.offset.setXYZ(i, p.x, p.y, p.z);
      this.shape.setXYZW(i, size, p.rot + t * (p.seed - 0.5) * 1.6, erode * 0.95, p.seed);
      this.colour.setXYZW(i, A.r, A.g, A.b, p.alpha * Math.min(1, t * 14 + 0.45));
      this.look.setXYZW(i, p.heat * Math.max(0, 1 - t * 1.15), p.kind, p.floorY, p.stretch);
    }
    this.geometry.instanceCount = n;
    this.mesh.visible = n > 0;
    for (const a of [this.offset, this.shape, this.colour, this.look]) a.needsUpdate = true;
  }
}
