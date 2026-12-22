import * as THREE from 'three';
import type { Point3 } from './camera-pose.js';
import { poseToPosition } from './camera-pose.js';
import { resolveOcclusion, type SdfSampler } from './camera-occlusion.js';
import type { InsetView, RenderLoop } from '../render-loop.js';

/** Where the inset sits, as fractions of the frame (from the left and the top). */
export const INSET_RECT = { x: 0.705, y: 0.34, w: 0.28, h: 0.28 } as const;

/** Beyond this distance from the lens a landing spot is too small to read in the main view. */
const READABLE = 17;

/**
 * A small second view of where the current aim lands, shown only while the main picture cannot
 * show it readably (off screen or far away).
 */
export class LandingInset {
  private readonly camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 600);
  private landing: Point3 | null = null;
  private shown = false;
  private readonly probe = new THREE.Vector3();

  constructor(
    loop: RenderLoop,
    private readonly main: THREE.PerspectiveCamera,
    private readonly sdf: SdfSampler,
    private readonly onShow: (shown: boolean) => void,
  ) {
    loop.setInset?.(() => this.view());
  }

  /** The likely flight path of the aim (null when nobody is aiming). */
  setPath(path: readonly Point3[] | null): void {
    const end = path && path.length > 1 ? path[path.length - 1]! : null;
    this.landing = end ? { ...end } : null;
    if (!end || !path) return;
    const from = path[0]!;
    const pose = {
      target: { x: end.x, y: end.y + 0.6, z: end.z },
      yaw: Math.atan2(from.z - end.z, from.x - end.x),
      pitch: 0.5,
      distance: 10,
    };
    const clear = resolveOcclusion(pose, this.sdf, { maxPitch: 1.2 }).pose;
    const eye = poseToPosition(clear);
    this.camera.position.set(eye.x, eye.y, eye.z);
    this.camera.lookAt(clear.target.x, clear.target.y, clear.target.z);
  }

  /** The second view for this frame, or null when the main one is enough. */
  view(): InsetView | null {
    const show = this.landing !== null && !this.readable(this.landing);
    if (show !== this.shown) {
      this.shown = show;
      this.onShow(show);
    }
    if (!show) return null;
    const aspect = (this.main.aspect * INSET_RECT.w) / INSET_RECT.h;
    if (this.camera.aspect !== aspect) {
      this.camera.aspect = aspect;
      this.camera.updateProjectionMatrix();
    }
    return { camera: this.camera, rect: INSET_RECT };
  }

  private readable(p: Point3): boolean {
    this.probe.set(p.x, p.y, p.z);
    if (this.probe.distanceTo(this.main.position) > READABLE) return false;
    this.probe.project(this.main);
    return this.probe.z < 1 && Math.abs(this.probe.x) < 0.8 && Math.abs(this.probe.y) < 0.75;
  }
}
