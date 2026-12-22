import * as THREE from 'three';

/** Points kept per ribbon. */
const POINTS = 36;

const VERT = /* glsl */ `
attribute vec3 aDir;
attribute vec2 aRibbon; // side (-1 or 1), age fraction (0 head .. 1 tail)
uniform float uWidth;
varying vec2 vRibbon;
void main() {
  vec3 side = normalize(cross(aDir, cameraPosition - position) + vec3(0.00001));
  float w = uWidth * pow(1.0 - aRibbon.y, 0.8);
  vec3 world = position + side * aRibbon.x * w;
  vRibbon = aRibbon;
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
}`;

const FRAG = /* glsl */ `
uniform vec3 uColour;
varying vec2 vRibbon;
void main() {
  float v = abs(vRibbon.x);
  float tail = 1.0 - vRibbon.y;
  // White-hot spine, saturated body, a thin darker lip so it reads against a pale sky.
  vec3 col = mix(vec3(1.25), uColour, smoothstep(0.12, 0.45, v + vRibbon.y * 0.55));
  col *= 1.0 - 0.45 * smoothstep(0.7, 0.95, v);
  float a = (1.0 - smoothstep(0.85, 1.0, v)) * smoothstep(0.0, 0.55, tail);
  if (a < 0.01) discard;
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb, a * 0.95);
}`;

/** A tapered camera-facing streak through a projectile's recent positions. */
export class RibbonTrail {
  /** The mesh to add to the scene. */
  readonly mesh: THREE.Mesh;
  private readonly geometry = new THREE.BufferGeometry();
  private readonly material: THREE.ShaderMaterial;
  private readonly position: THREE.BufferAttribute;
  private readonly dir: THREE.BufferAttribute;
  private readonly ribbon: THREE.BufferAttribute;
  /** Newest first: x, y, z, birth time. */
  private readonly points: [number, number, number, number][] = [];
  private time = 0;

  /** Creates an empty ribbon of half width `width` whose points last `life` seconds. */
  constructor(
    colour: number,
    width: number,
    private readonly life = 0.3,
  ) {
    const dyn = (size: number): THREE.BufferAttribute => {
      const a = new THREE.BufferAttribute(new Float32Array(POINTS * 2 * size), size);
      a.setUsage(THREE.DynamicDrawUsage);
      return a;
    };
    this.position = dyn(3);
    this.dir = dyn(3);
    this.ribbon = dyn(2);
    const index: number[] = [];
    for (let i = 0; i + 1 < POINTS; i++) {
      const k = i * 2;
      index.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
    }
    this.geometry.setIndex(index);
    this.geometry.setAttribute('position', this.position);
    this.geometry.setAttribute('aDir', this.dir);
    this.geometry.setAttribute('aRibbon', this.ribbon);
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: {
        uColour: { value: new THREE.Color(colour) },
        uWidth: { value: width },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.name = 'ribbon';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 9;
    this.mesh.visible = false;
  }

  /** True once every point has faded. */
  get empty(): boolean {
    return this.points.length === 0;
  }

  /** Adds the projectile's current position. */
  push(x: number, y: number, z: number): void {
    this.points.unshift([x, y, z, this.time]);
    if (this.points.length > POINTS) this.points.pop();
  }

  /** Ages the ribbon and rebuilds its strip. */
  advance(dt: number): void {
    this.time += dt;
    while (this.points.length) {
      const last = this.points[this.points.length - 1] as [number, number, number, number];
      if (this.time - last[3] <= this.life) break;
      this.points.pop();
    }
    const n = this.points.length;
    this.mesh.visible = n > 1;
    this.geometry.setDrawRange(0, Math.max(0, n - 1) * 6);
    for (let i = 0; i < n; i++) this.write(i, n);
    for (const a of [this.position, this.dir, this.ribbon]) a.needsUpdate = true;
  }

  /** Frees GPU resources and detaches. */
  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
    this.mesh.removeFromParent();
  }

  private write(i: number, n: number): void {
    const p = this.points[i] as [number, number, number, number];
    const a = this.points[Math.max(0, i - 1)] as [number, number, number, number];
    const b = this.points[Math.min(n - 1, i + 1)] as [number, number, number, number];
    const age = Math.min(1, (this.time - p[3]) / this.life);
    for (let s = 0; s < 2; s++) {
      const v = i * 2 + s;
      this.position.setXYZ(v, p[0], p[1], p[2]);
      this.dir.setXYZ(v, a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      this.ribbon.setXY(v, s === 0 ? -1 : 1, age);
    }
  }
}
