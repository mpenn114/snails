import * as THREE from 'three';

/** Height of the ground at (x, z), searching downwards from `fromY`. */
export type GroundSampler = (x: number, z: number, fromY: number) => number;

const SPOKES = 36;
const RINGS = 8;

const VERT = /* glsl */ `
attribute vec2 aPolar; // radius fraction, angle
varying vec2 vPolar;
void main() {
  vPolar = aPolar;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const FRAG = /* glsl */ `
uniform float uAge;
uniform vec3 uColour;
uniform float uSeed;
varying vec2 vPolar;
void main() {
  float front = 1.0 - pow(1.0 - uAge, 3.0);
  float a = vPolar.y;
  float ragged = 0.05 * sin(a * 7.0 + uSeed) + 0.035 * sin(a * 17.0 + uSeed * 3.0);
  float r = vPolar.x + ragged;
  float band = smoothstep(front - 0.34, front - 0.03, r) * (1.0 - smoothstep(front - 0.02, front, r));
  float alpha = band * (1.0 - uAge) * (1.0 - smoothstep(0.85, 1.0, vPolar.x));
  if (alpha < 0.01) discard;
  vec3 col = mix(uColour, vec3(1.0), smoothstep(front - 0.09, front - 0.03, r) * (1.0 - uAge));
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** A dust shockwave draped over the terrain: its vertices follow the ground when spawned. */
export class GroundWave {
  /** The mesh to add to the scene. */
  readonly mesh: THREE.Mesh;
  private readonly geometry = new THREE.BufferGeometry();
  private readonly material: THREE.ShaderMaterial;
  private readonly position: THREE.BufferAttribute;
  private age = 0;
  private life = 0;

  /** Creates an idle wave. */
  constructor() {
    const count = SPOKES * (RINGS + 1);
    this.position = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
    const polar = new Float32Array(count * 2);
    const index: number[] = [];
    for (let s = 0; s < SPOKES; s++) {
      for (let r = 0; r <= RINGS; r++) {
        const i = s * (RINGS + 1) + r;
        polar[i * 2] = r / RINGS;
        polar[i * 2 + 1] = (s / SPOKES) * Math.PI * 2;
        if (r === RINGS) continue;
        const j = ((s + 1) % SPOKES) * (RINGS + 1) + r;
        index.push(i, i + 1, j, j, i + 1, j + 1);
      }
    }
    this.geometry.setAttribute('position', this.position);
    this.geometry.setAttribute('aPolar', new THREE.BufferAttribute(polar, 2));
    this.geometry.setIndex(index);
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: {
        uAge: { value: 0 },
        uColour: { value: new THREE.Color() },
        uSeed: { value: 0 },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.name = 'ground-wave';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    this.mesh.visible = false;
  }

  /** Drapes a wave of `radius` metres around (x, y, z) and starts it. */
  start(
    at: { x: number; y: number; z: number },
    radius: number,
    colour: number,
    life: number,
    ground: GroundSampler,
    seed: number,
  ): void {
    const top = at.y + radius * 0.8;
    for (let s = 0; s < SPOKES; s++) {
      const a = (s / SPOKES) * Math.PI * 2;
      for (let r = 0; r <= RINGS; r++) {
        const d = (r / RINGS) * radius;
        const x = at.x + Math.cos(a) * d;
        const z = at.z + Math.sin(a) * d;
        this.position.setXYZ(s * (RINGS + 1) + r, x, ground(x, z, top) + 0.12, z);
      }
    }
    this.position.needsUpdate = true;
    this.age = 0;
    this.life = life;
    (this.material.uniforms.uColour?.value as THREE.Color).set(colour);
    (this.material.uniforms.uSeed as THREE.IUniform<number>).value = seed * 40;
    this.mesh.visible = true;
    this.advance(0);
  }

  /** Ages the wave; it hides itself when done. */
  advance(dt: number): void {
    if (!this.mesh.visible) return;
    this.age += dt;
    const t = this.age / this.life;
    if (t >= 1) this.mesh.visible = false;
    (this.material.uniforms.uAge as THREE.IUniform<number>).value = Math.min(1, t);
  }

  /** Frees GPU resources and detaches the mesh. */
  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
    this.mesh.removeFromParent();
  }
}
