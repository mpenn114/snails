import * as THREE from 'three';
import type { Point3 } from './camera-pose.js';

/** Height of a snail's eyes above its position (metres). */
export const EYE_HEIGHT = 1.25;
/** How far ahead of the snail's middle its eyes are (metres). */
const EYE_FORWARD = 0.3;
/** Aim elevations are kept just short of straight up or down, where "look at" breaks down. */
const MAX_LOOK = 1.5;
/** Time to move in or out of the eyes (seconds). */
const MOVE_SECONDS = 0.28;
const NEAR = 0.1;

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
  return (around.others ?? []).some((o) => {
    const ahead = (o.x - p.x) * fx + (o.z - p.z) * fz;
    const aside = Math.abs((o.z - p.z) * fx - (o.x - p.x) * fz);
    return ahead > -1 && ahead < 2.5 && aside < 1 && p.y - o.y < 1.7 && p.y > o.y - 0.5;
  });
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
  private readonly probe = new THREE.PerspectiveCamera();
  private readonly eye = new THREE.Vector3();

  /** Looks from `aim`, or (null) returns the camera to whoever drives it. */
  set(aim: EyeAim | null, around: EyeSurroundings = {}): void {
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
    const step = dt / MOVE_SECONDS;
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
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }

  private restore(camera: THREE.PerspectiveCamera): void {
    if (this.near === null) return;
    camera.near = this.near;
    this.near = null;
    camera.updateProjectionMatrix();
  }
}
