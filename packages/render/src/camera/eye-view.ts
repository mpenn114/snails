import * as THREE from 'three';
import { LAUNCH_HEIGHT } from '@snails/core';
import type { Point3 } from './camera-pose.js';

/** Height of a snail's eyes above its position (metres). */
export const EYE_HEIGHT = LAUNCH_HEIGHT;
/** How far ahead of the snail's middle its eyes are (metres). */
const EYE_FORWARD = 0.3;
/** Aim elevations are kept just short of straight up or down, where "look at" breaks down. */
const MAX_LOOK = 1.5;
/** Time to move in or out of the eyes (seconds). */
const MOVE_SECONDS = 0.28;
const NEAR = 0.1;
/** How far below the top of the screen the crosshair sits (share of its height). */
export const CROSSHAIR_AT = { landscape: 0.28, portrait: 0.3 } as const;

/** What a first-person view looks from and along. */
export interface EyeAim {
  /** The snail's position. */
  position: Point3;
  /** Yaw as `Snail.facing` (0 = +X, π/2 = -Z). */
  facing: number;
  /** Elevation (radians). */
  angle: number;
  /** Above 1 narrows the view. */
  zoom?: number;
}

/** What the eyes must stay out of. */
export interface EyeSurroundings {
  isSolid?: (p: Point3) => boolean;
  /** Positions of the other snails. */
  others?: readonly Point3[];
  /** Bounding spheres of scenery. */
  props?: readonly (Point3 & { r: number })[];
}

/** Vertical field of view (degrees): tall on a portrait screen, flatter held sideways. */
export function eyeFov(aspect: number): number {
  return aspect < 1 ? 68 : 52;
}

/** Unit vector along a yaw and elevation: the direction a shot leaves in. */
export function lookDirection(facing: number, angle: number): Point3 {
  return {
    x: Math.cos(facing) * Math.cos(angle),
    y: Math.sin(angle),
    z: -Math.sin(facing) * Math.cos(angle),
  };
}

/** Whether a snail at `other` stands close in front and would hide the ground ahead. */
export function hidesView(aim: EyeAim, other: Point3): boolean {
  const [fx, fz] = [Math.cos(aim.facing), -Math.sin(aim.facing)];
  const [dx, dz] = [other.x - aim.position.x, other.z - aim.position.z];
  const ahead = dx * fx + dz * fz;
  const aside = Math.abs(dz * fx - dx * fz);
  return ahead > 0 && ahead < 2.8 && aside < 1.3 && Math.abs(other.y - aim.position.y) < 1.5;
}

/** True when a view from `p` would be inside rock or another snail. */
function blocked(p: Point3, dir: Point3, around: EyeSurroundings): boolean {
  const solid = around.isSolid;
  if (solid) {
    const ahead = { x: p.x + dir.x * 0.6, y: p.y + dir.y * 0.6, z: p.z + dir.z * 0.6 };
    const probes = [p, ahead, { ...p, x: p.x + 0.3 }, { ...p, x: p.x - 0.3 }];
    probes.push({ ...p, z: p.z + 0.3 }, { ...p, z: p.z - 0.3 });
    if (probes.some(solid)) return true;
  }
  // Another snail at the eyes or just in front of them fills the screen.
  const flat = Math.hypot(dir.x, dir.z) || 1;
  const [fx, fz] = [dir.x / flat, dir.z / flat];
  const inProp = (around.props ?? []).some((o) =>
    [0, 0.8, 1.6].some(
      (s) => Math.hypot(o.x - p.x - dir.x * s, o.y - p.y - dir.y * s, o.z - p.z - dir.z * s) < o.r,
    ),
  );
  return (
    inProp ||
    (around.others ?? []).some((o) => {
      const ahead = (o.x - p.x) * fx + (o.z - p.z) * fz;
      const aside = Math.abs((o.z - p.z) * fx - (o.x - p.x) * fz);
      return ahead > -1 && ahead < 0.8 && aside < 0.9 && p.y - o.y < 1.8 && p.y > o.y - 0.5;
    })
  );
}

/** Where the eyes are: at stalk height, lifted as far as needed to see out. */
export function eyePosition(aim: EyeAim, around: EyeSurroundings = {}): Point3 {
  const dir = lookDirection(aim.facing, aim.angle);
  const base = {
    x: aim.position.x + Math.cos(aim.facing) * EYE_FORWARD,
    y: aim.position.y + EYE_HEIGHT,
    z: aim.position.z - Math.sin(aim.facing) * EYE_FORWARD,
  };
  for (let lift = 0; lift <= 4; lift += 0.25) {
    const p = { ...base, y: base.y + lift };
    if (!blocked(p, dir, around)) return p;
  }
  return base;
}

/**
 * Takes a camera into a snail's eyes and back. Call {@link update} every frame after whatever
 * normally drives the camera: it blends from that pose to the eye pose, looking exactly along the
 * aim with no smoothing of the direction.
 */
export class EyeCamera {
  private aim: EyeAim | null = null;
  private last: EyeAim | null = null;
  private around: EyeSurroundings = {};
  private weight = 0;
  private near: number | null = null;
  private linger = 0;
  private readonly probe = new THREE.PerspectiveCamera();
  private readonly eye = new THREE.Vector3();

  /**
   * Looks from `aim`, or (null) returns the camera to whoever drives it, after staying in the
   * eyes for `linger` seconds more (to watch a shot leave).
   */
  set(aim: EyeAim | null, around: EyeSurroundings = {}, linger = 0): void {
    this.linger = aim ? 0 : Math.max(linger, this.aim ? 0 : this.linger);
    this.aim = aim;
    this.last = aim ?? this.last;
    this.around = around;
  }

  /** How far into the eyes the camera is (0..1). */
  get amount(): number {
    return this.weight;
  }

  /** Writes the camera for this frame. */
  update(camera: THREE.PerspectiveCamera, dt: number): void {
    const staying = !this.aim && this.linger > 0;
    if (staying) this.linger -= dt;
    const step = staying ? 0 : dt / MOVE_SECONDS;
    this.weight = Math.min(1, Math.max(0, this.weight + (this.aim ? step : -step)));
    const aim = this.aim ?? this.last;
    if (this.weight === 0 || !aim) return this.restore(camera);
    const t = this.weight * this.weight * (3 - 2 * this.weight);
    const at = eyePosition(aim, this.around);
    const angle = Math.min(MAX_LOOK, Math.max(-MAX_LOOK, aim.angle));
    const dir = lookDirection(aim.facing, angle);
    this.probe.position.set(at.x, at.y, at.z);
    this.probe.lookAt(at.x + dir.x, at.y + dir.y, at.z + dir.z);
    camera.position.lerp(this.eye.set(at.x, at.y, at.z), t);
    camera.quaternion.slerp(this.probe.quaternion, t);
    camera.fov += (eyeFov(camera.aspect) / Math.max(1, aim.zoom ?? 1) - camera.fov) * t;
    this.near ??= camera.near;
    camera.near = NEAR;
    this.shiftLens(camera, t);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }

  /** Moves the lens up so the aim direction shows high on screen, leaving the ground in view. */
  private shiftLens(camera: THREE.PerspectiveCamera, t: number): void {
    const a = camera.aspect;
    const at = a < 1 ? CROSSHAIR_AT.portrait : CROSSHAIR_AT.landscape;
    camera.setViewOffset(a, 1, 0, (0.5 - at) * t, a, 1);
  }

  private restore(camera: THREE.PerspectiveCamera): void {
    if (this.near === null) return;
    camera.near = this.near;
    this.near = null;
    camera.clearViewOffset();
    camera.updateProjectionMatrix();
  }
}
