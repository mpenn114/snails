import * as THREE from 'three';

/** One spark or droplet to emit. */
export interface StreakSpec {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  /** Half width in metres. */
  width: number;
  /** Seconds of velocity the streak trails behind. */
  trail: number;
  gravity: number;
  drag: number;
  /** sRGB hex. */
  colour: number;
  /** HDR brightness. */
  gain: number;
  /** Twinkle strength 0..1 (lingering embers). */
  flicker?: number;
}

interface Streak extends Required<StreakSpec> {
  age: number;
  phase: number;
  alive: boolean;
}

const VERT = /* glsl */ `
attribute vec3 aHead;
attribute vec3 aTail;
attribute vec4 aColour; // rgb (HDR), half width
varying vec3 vColour;
varying vec2 vUv;
void main() {
  vec3 axis = aHead - aTail;
  vec3 mid = (aHead + aTail) * 0.5;
  float len = length(axis);
  vec3 dir = len > 0.0001 ? axis / len : vec3(0.0, 1.0, 0.0);
  vec3 side = normalize(cross(dir, cameraPosition - mid) + vec3(0.00001));
  float w = aColour.w;
  float along = position.x * (len + w * 2.0);
  vec3 world = mid + dir * along + side * position.y * 2.0 * w;
  vUv = position.xy * 2.0;
  vColour = aColour.rgb;
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
}`;

const FRAG = /* glsl */ `
varying vec3 vColour;
varying vec2 vUv;
void main() {
  // Teardrop: bright rounded head, thinning tail.
  float head = vUv.x * 0.5 + 0.5;
  float d = abs(vUv.y) / mix(0.25, 1.0, head);
  float a = (1.0 - smoothstep(0.55, 1.0, d)) * smoothstep(0.0, 0.5, head) * smoothstep(1.0, 0.86, head);
  if (a < 0.02) discard;
  vec3 col = vColour * (1.0 + smoothstep(0.5, 1.0, head) * (1.0 - d));
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a, a * 0.55);
}`;

const C = new THREE.Color();

/** A pool of velocity-stretched streaks (sparks, embers, droplets) drawn in one call. */
export class SparkStreaks {
  /** The mesh to add to the scene. */
  readonly mesh: THREE.Mesh;
  private readonly items: Streak[];
  private readonly geometry = new THREE.InstancedBufferGeometry();
  private readonly material: THREE.ShaderMaterial;
  private readonly head: THREE.InstancedBufferAttribute;
  private readonly tail: THREE.InstancedBufferAttribute;
  private readonly colour: THREE.InstancedBufferAttribute;
  private cursor = 0;

  /** Creates `capacity` slots. */
  constructor(capacity: number) {
    const n = Math.max(1, Math.floor(capacity));
    this.items = Array.from({ length: n }, () => ({
      ...{ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, width: 0, trail: 0, gravity: 0 },
      ...{ drag: 0, colour: 0, gain: 1, flicker: 0, age: 0, phase: 0, alive: false },
    }));
    const quad = new THREE.PlaneGeometry(1, 1);
    this.geometry.index = quad.index;
    this.geometry.setAttribute('position', quad.getAttribute('position'));
    const dyn = (name: string, size: number): THREE.InstancedBufferAttribute => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(n * size), size);
      a.setUsage(THREE.DynamicDrawUsage);
      this.geometry.setAttribute(name, a);
      return a;
    };
    this.head = dyn('aHead', 3);
    this.tail = dyn('aTail', 3);
    this.colour = dyn('aColour', 4);
    this.geometry.instanceCount = 0;
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.name = 'spark-streaks';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 12;
    this.mesh.visible = false;
  }

  /** Number of live streaks. */
  get live(): number {
    let n = 0;
    for (const s of this.items) if (s.alive) n++;
    return n;
  }

  /** Emits into the oldest ring slot. */
  emit(spec: StreakSpec): void {
    const s = this.items[this.cursor] as Streak;
    this.cursor = (this.cursor + 1) % this.items.length;
    Object.assign(s, { flicker: 0 }, spec, { age: 0, phase: this.cursor * 2.4, alive: true });
  }

  /** Steps and uploads the live streaks. */
  advance(dt: number): void {
    let n = 0;
    for (const s of this.items) {
      if (!s.alive) continue;
      s.age += dt;
      if (s.age >= s.life) {
        s.alive = false;
        continue;
      }
      const damp = Math.max(0, 1 - s.drag * dt);
      s.vx *= damp;
      s.vz *= damp;
      s.vy = s.vy * damp - s.gravity * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      this.write(n++, s);
    }
    this.geometry.instanceCount = n;
    this.mesh.visible = n > 0;
    for (const a of [this.head, this.tail, this.colour]) a.needsUpdate = true;
  }

  /** Frees GPU resources and detaches the mesh. */
  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
    this.mesh.removeFromParent();
  }

  private write(i: number, s: Streak): void {
    const t = s.age / s.life;
    const k = Math.min(s.trail, s.age);
    this.head.setXYZ(i, s.x, s.y, s.z);
    this.tail.setXYZ(i, s.x - s.vx * k, s.y - s.vy * k, s.z - s.vz * k);
    const twinkle = 1 - s.flicker * (0.5 + 0.5 * Math.sin(s.age * 23 + s.phase));
    C.set(s.colour).multiplyScalar(s.gain * twinkle);
    const w = s.width * (1 - t * t * 0.75);
    this.colour.setXYZW(i, C.r, C.g, C.b, w);
  }
}
