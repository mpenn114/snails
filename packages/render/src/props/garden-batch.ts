/** One instanced scenery mesh whose pieces can fall away or fade. */
import * as THREE from 'three';
import type { SdfGrid } from '@snails/core';
import type { Spot } from './dressing-plan.js';
import { hasGround } from './prop-plan.js';

/** Behaviour of a batch. */
export interface BatchOptions {
  /** 0 upright, 1 flush with the slope. */
  lean: number;
  /** Pieces tumble down when their ground goes, rather than vanishing. */
  falls: boolean;
  /** Set (with `fadeHeight`) for tall props that fade when they hide a snail. */
  fadeRadius?: number;
  fadeHeight?: number;
}

/** Ground checks per batch per frame. */
const CHECK_SLICE = 700;
const FALL_SECONDS = 0.9;
const UP = new THREE.Vector3(0, 1, 0);
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

interface Falling {
  index: number;
  age: number;
  base: THREE.Matrix4;
}

/** Instances in fixed slots; a removed piece collapses its slot to a zero matrix. */
export class GardenBatch {
  readonly mesh: THREE.InstancedMesh;
  /** True for hero props (they cast shadows). */
  big = false;
  private readonly alive: boolean[];
  private readonly falling: Falling[] = [];
  private readonly fades: THREE.InstancedBufferAttribute | null = null;
  private readonly eye = new THREE.Vector3();
  private cursor = 0;

  /** Takes ownership of the geometry and material. */
  constructor(
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    private readonly spots: readonly Spot[],
    private readonly opts: BatchOptions,
  ) {
    this.mesh = new THREE.InstancedMesh(geometry, material, spots.length);
    this.mesh.frustumCulled = false;
    this.alive = spots.map(() => true);
    spots.forEach((s, i) => this.mesh.setMatrixAt(i, this.matrix(s)));
    if (opts.fadeRadius !== undefined) {
      this.fades = new THREE.InstancedBufferAttribute(new Float32Array(spots.length), 1);
      geometry.setAttribute('aFade', this.fades);
      this.mesh.onBeforeRender = (_r, _s, camera) => {
        this.eye.setFromMatrixPosition(camera.matrixWorld);
      };
    }
  }

  /** Pieces still standing. */
  get standing(): number {
    return this.alive.filter(Boolean).length;
  }

  private matrix(s: Spot): THREE.Matrix4 {
    const tilt = new THREE.Quaternion()
      .setFromUnitVectors(UP, new THREE.Vector3(s.normal.x, s.normal.y, s.normal.z))
      .slerp(new THREE.Quaternion(), 1 - this.opts.lean);
    const q = new THREE.Quaternion().setFromAxisAngle(UP, s.yaw).premultiply(tilt);
    const at = new THREE.Vector3(s.x, s.y - 0.04, s.z);
    return new THREE.Matrix4().compose(at, q, new THREE.Vector3().setScalar(s.scale));
  }

  /** Removes, at once, every piece the test picks out. */
  clear(inside: (spot: { x: number; z: number }) => boolean): void {
    this.spots.forEach((s, i) => {
      if (!this.alive[i] || !inside(s)) return;
      this.alive[i] = false;
      this.write(i, ZERO);
    });
  }

  /** Removes pieces (a rolling slice) whose ground has been carved or collapsed. */
  check(grid: SdfGrid, slice = CHECK_SLICE): void {
    const n = Math.min(slice, this.spots.length);
    for (let k = 0; k < n; k++) {
      const i = this.cursor;
      this.cursor = (this.cursor + 1) % this.spots.length;
      const s = this.spots[i] as Spot;
      if (!this.alive[i] || hasGround(grid, s)) continue;
      this.alive[i] = false;
      if (this.opts.falls) this.falling.push({ index: i, age: 0, base: this.matrix(s) });
      else this.write(i, ZERO);
    }
  }

  private write(i: number, m: THREE.Matrix4): void {
    this.mesh.setMatrixAt(i, m);
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  /** Tumbles dislodged pieces downwards, shrinking them away. */
  animate(dt: number): void {
    for (let n = this.falling.length - 1; n >= 0; n--) {
      const f = this.falling[n] as Falling;
      f.age += dt;
      const t = f.age / FALL_SECONDS;
      if (t >= 1) {
        this.write(f.index, ZERO);
        this.falling.splice(n, 1);
        continue;
      }
      const p = new THREE.Vector3();
      const q = new THREE.Quaternion();
      const s = new THREE.Vector3();
      f.base.decompose(p, q, s);
      p.y += 2 * f.age - 9 * f.age * f.age;
      const spin = f.index % 2 ? 4 : -4;
      q.premultiply(
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), spin * f.age),
      );
      s.multiplyScalar(1 - t * t);
      this.write(f.index, new THREE.Matrix4().compose(p, q, s));
    }
  }

  /** Fades tall pieces that sit on the line of sight to any snail. */
  fade(snails: readonly { x: number; y: number; z: number }[]): void {
    const fades = this.fades;
    if (!fades) return;
    let changed = false;
    this.spots.forEach((s, i) => {
      const r = (this.opts.fadeRadius as number) * s.scale + 0.35;
      const mid = (this.opts.fadeHeight as number) * s.scale * 0.5;
      // A tall piece right at the lens fills the picture whether or not it hides a snail.
      const atLens = Math.hypot(s.x - this.eye.x, s.y + mid - this.eye.y, s.z - this.eye.z) < 3 + r;
      const hidden = atLens || snails.some((snail) => occludes(this.eye, snail, s, mid, r));
      const target = hidden ? 1 : 0;
      const cur = fades.getX(i);
      if (cur === target) return;
      fades.setX(i, cur + Math.sign(target - cur) * Math.min(0.12, Math.abs(target - cur)));
      changed = true;
    });
    if (changed) fades.needsUpdate = true;
  }

  /** Frees the mesh, its geometry and material. */
  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}

/** True when a piece (centre `mid` above its base) covers the sight line from `eye` to a snail. */
export function occludes(
  eye: { x: number; y: number; z: number },
  snail: { x: number; y: number; z: number },
  piece: { x: number; y: number; z: number },
  mid: number,
  radius: number,
): boolean {
  const d = [snail.x - eye.x, snail.y + 0.5 - eye.y, snail.z - eye.z] as const;
  const v = [piece.x - eye.x, piece.y + mid - eye.y, piece.z - eye.z] as const;
  const len2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2];
  const t = (v[0] * d[0] + v[1] * d[1] + v[2] * d[2]) / Math.max(len2, 1e-6);
  if (t <= 0 || t >= 1) return false;
  return Math.hypot(v[0] - d[0] * t, v[1] - d[1] * t, v[2] - d[2] * t) < radius + mid * 0.35;
}
