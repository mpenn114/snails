import * as THREE from 'three';

const VERT = /* glsl */ `
uniform float uSize;
varying vec2 vUv;
void main() {
  vUv = position.xy * 2.0;
  vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  mv.xyz += normalize(-mv.xyz) * uSize;
  mv.xy += position.xy * 2.0 * uSize;
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = /* glsl */ `
uniform vec3 uColour;
uniform float uAge;
uniform float uSeed;
varying vec2 vUv;
void main() {
  float r = length(vUv);
  float a = atan(vUv.y, vUv.x) + uSeed;
  // A star burst of uneven rays round a solid hot core.
  float rays = pow(abs(sin(a * 4.0)), 5.0) * 0.55 + pow(abs(sin(a * 7.0 + 2.0)), 9.0) * 0.35;
  float core = 1.0 - smoothstep(0.26, 0.42, r);
  float star = 1.0 - smoothstep(0.3 + rays * 0.65 - 0.08, 0.3 + rays * 0.65, r);
  float halo = pow(max(0.0, 1.0 - r), 2.0);
  float fade = 1.0 - uAge * uAge;
  vec3 col = mix(uColour * (star * 1.25 + halo * 0.6), vec3(2.6, 2.3, 1.1), core);
  float alpha = clamp(max(core, star * 0.9), 0.0, 1.0) * fade;
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * max(alpha, halo * fade * 0.55), alpha * 0.85);
}`;

/** The one- or two-frame white-hot star at the heart of a blast. */
export class FlashBurst {
  /** The mesh to add to the scene. */
  readonly mesh: THREE.Mesh;
  private readonly material: THREE.ShaderMaterial;

  /** Creates a hidden flash sharing `geometry` (a unit plane). */
  constructor(geometry: THREE.PlaneGeometry) {
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: {
        uSize: { value: 1 },
        uAge: { value: 0 },
        uSeed: { value: 0 },
        uColour: { value: new THREE.Color() },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    this.mesh = new THREE.Mesh(geometry, this.material);
    this.mesh.name = 'flash';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 13;
    this.mesh.visible = false;
  }

  /** Places the flash. */
  start(x: number, y: number, z: number, colour: number, seed: number): void {
    this.mesh.position.set(x, y, z);
    this.mesh.updateMatrixWorld();
    (this.material.uniforms.uColour?.value as THREE.Color).set(colour);
    (this.material.uniforms.uSeed as THREE.IUniform<number>).value = seed * 6.28;
  }

  /** Shows the flash at normalised age `t` with `size` metres of half width; t >= 1 hides it. */
  set(t: number, size: number): void {
    this.mesh.visible = t < 1;
    (this.material.uniforms.uAge as THREE.IUniform<number>).value = Math.min(1, t);
    (this.material.uniforms.uSize as THREE.IUniform<number>).value = size * (0.75 + 0.45 * t);
  }

  /** Frees the material and detaches. */
  dispose(): void {
    this.material.dispose();
    this.mesh.removeFromParent();
  }
}
