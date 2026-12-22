import * as THREE from 'three';

const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = position.xz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const FRAG = /* glsl */ `
uniform float uAge;
uniform float uSeed;
uniform float uStrength;
varying vec2 vUv;
void main() {
  float a = atan(vUv.y, vUv.x);
  float r = length(vUv) + 0.025 * sin(a * 9.0 + uSeed * 30.0) + 0.02 * sin(a * 5.0 - uAge * 9.0);
  float front = 0.15 + 0.85 * (1.0 - (1.0 - uAge) * (1.0 - uAge));
  float width = mix(0.22, 0.05, uAge);
  float band = smoothstep(front - width, front - width * 0.3, r) * (1.0 - smoothstep(front - 0.02, front, r));
  // A churned foam patch in the middle that breaks into blotches as it fades.
  float blot = sin(vUv.x * 17.0 + uSeed * 9.0) * sin(vUv.y * 15.0 - uSeed * 7.0) + sin((vUv.x + vUv.y) * 29.0);
  float patch = (1.0 - smoothstep(0.2, 0.45, r)) * step(uAge * 2.6 - 1.2, blot * 0.5) * (1.0 - smoothstep(0.3, 0.75, uAge));
  float alpha = max(band * (1.0 - uAge), patch * 0.8) * uStrength;
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(vec3(0.93, 0.98, 1.0), alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** One expanding foam ring lying on the sea. */
export class WaterRing {
  /** The mesh to add to the scene. */
  readonly mesh: THREE.Mesh;
  /** Whether the ring is waiting or animating. */
  active = false;
  private readonly material: THREE.ShaderMaterial;
  private age = 0;
  private life = 1;

  /** Creates an idle ring over a flat unit-radius `plane`. */
  constructor(plane: THREE.BufferGeometry) {
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: { uAge: { value: 0 }, uSeed: { value: 0 }, uStrength: { value: 1 } },
      transparent: true,
      depthWrite: false,
    });
    this.mesh = new THREE.Mesh(plane, this.material);
    this.mesh.name = 'water-ring';
    this.mesh.renderOrder = 2;
    this.mesh.visible = false;
  }

  /** Starts a ring of final `radius` metres after `delay` seconds. */
  start(
    x: number,
    y: number,
    z: number,
    radius: number,
    life: number,
    delay: number,
    strength: number,
    seed: number,
  ): void {
    this.mesh.position.set(x, y, z);
    this.mesh.scale.set(radius, 1, radius);
    this.age = -delay;
    this.life = life;
    this.active = true;
    (this.material.uniforms.uSeed as THREE.IUniform<number>).value = seed;
    (this.material.uniforms.uStrength as THREE.IUniform<number>).value = strength;
    this.advance(0);
  }

  /** Ages the ring and hides it when done. */
  advance(dt: number): void {
    if (!this.active) return;
    this.age += dt;
    this.active = this.age < this.life;
    this.mesh.visible = this.active && this.age >= 0;
    (this.material.uniforms.uAge as THREE.IUniform<number>).value = Math.max(
      0,
      Math.min(1, this.age / this.life),
    );
  }

  /** Frees the material and detaches. */
  dispose(): void {
    this.material.dispose();
    this.mesh.removeFromParent();
  }
}
