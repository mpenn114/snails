import * as THREE from 'three';
import type { GameSnapshot } from '@snails/core';
import type { FrameUpdater, RenderState } from '../render-loop.js';
import { CameraShake, type ShakeOffset } from '../effects/camera-shake.js';
import {
  boundsFromTerrain,
  clampPoint,
  clampPose,
  clonePose,
  poseToPosition,
  yawBehindFacing,
  type CameraPose,
  type Point3,
  type PoseLimits,
  type WorldBounds,
} from './camera-pose.js';
import {
  eyePose,
  pullOutOfRock,
  resolveOcclusion,
  type OcclusionOptions,
  type SdfSampler,
} from './camera-occlusion.js';
import { clamp, dampStep, unwrapAngle, type DampState } from './damping.js';
import { FollowTracker, type FollowFocus } from './follow-tracker.js';
import type { Director } from './director.js';
import { ViewWatch } from './view-watch.js';
import { WalkCamera } from './walk-camera.js';
import { judgeView, ViewSolver, type Occluder } from './viewpoint.js';

/** Camera behaviour. */
export type CameraMode = 'follow' | 'free' | 'cinematic' | 'eye';

/** Scripted shot for cinematic mode. */
export type CinematicShot =
  | { kind: 'orbit'; center: Point3; distance: number; pitch: number; rate: number }
  | {
      kind: 'overview';
      rate: number;
      /** Horizontal span (m) to fit; default: the bounds. */ extent?: number;
    };

/** Input deltas for free mode (already scaled by the caller: radians, metres, log-zoom). */
export interface FreeCameraInput {
  /** x = yaw delta, y = pitch delta (radians). */
  orbitDelta?: { x: number; y: number };
  /** x = right, y = forward along the ground (metres). */
  panDelta?: { x: number; y: number };
  /** Positive zooms out; distance is scaled by exp(zoomDelta). */
  zoomDelta?: number;
}

/** Rig configuration; every field is optional. */
export interface CameraRigOptions {
  mode?: CameraMode;
  /** World bounds the camera must stay inside; derived from the terrain when omitted. */
  bounds?: WorldBounds;
  limits?: Partial<PoseLimits>;
  /** Third-person follow distance and pitch. */
  followDistance?: number;
  followPitch?: number;
  /** Radians added to the behind-the-snail follow yaw (three-quarter view); 0 sits directly behind. */
  followYawOffset?: number;
  /** Smoothing times in seconds. */
  followSmoothTime?: number;
  freeSmoothTime?: number;
  cinematicSmoothTime?: number;
  /** Smoothing time while blending between modes, and how long that lasts. */
  transitionSmoothTime?: number;
  transitionDuration?: number;
  /** Seconds the follow camera lingers on an explosion. */
  explosionHold?: number;
  /** Minimum camera height above the ground returned by `heightAt`. */
  groundClearance?: number;
  /** Optional ground height query (x, z) -> y; keeps the camera above terrain. */
  heightAt?: (x: number, z: number) => number;
  /**
   * Terrain signed distance (negative = rock). Enables occlusion avoidance: the follow camera
   * raises its pitch and pulls in when rock is between it and the snail (tunnels, overhangs),
   * and no mode leaves the camera inside rock.
   */
  sdf?: SdfSampler;
  occlusion?: OcclusionOptions;
  /** Movement shots use the calm over-and-behind {@link WalkCamera} (phones). */
  walkFollow?: boolean;
  /** Shot used when entering cinematic mode. */
  shot?: CinematicShot;
  /** Multiplies every smoothing time (reduced motion slows pans); default 1. */
  panSlowdown?: number;
  /** Multiplies blast camera shake amplitude (reduced motion passes 0); default 1. */
  shakeScale?: number;
  /** When given, follow mode shows the director's shots instead of a fixed follow view. */
  director?: Director;
  /** Scenery the director's shots should look around; asked once per new shot. */
  occluders?: () => readonly Occluder[];
}

const DEFAULT_LIMITS: PoseLimits = {
  minPitch: 0.1,
  maxPitch: 1.45,
  minDistance: 3,
  maxDistance: 400,
};

/** Pose limits used for the final camera placement: loose enough for the close/eye views. */
const PLACEMENT_LIMITS: Partial<PoseLimits> = { minPitch: -0.5, minDistance: 0.4 };

/** Smoothing time while mending a picture that broke the framing rules, in seconds. */
const HASTE = 0.1;

/** Fastest an eased directed shot changes each axis, per second (metres or radians). */
const MAX_SPEED = { tx: 30, ty: 18, tz: 30, yaw: 2.2, pitch: 0.9, dist: 30 };

type Axis = 'tx' | 'ty' | 'tz' | 'yaw' | 'pitch' | 'dist';
const AXES: readonly Axis[] = ['tx', 'ty', 'tz', 'yaw', 'pitch', 'dist'];

/** A framed centre can fall inside a hill; lifts it out or the camera collapses onto it. */
function liftOutOfRock(target: Point3, sdf: SdfSampler): void {
  for (let i = 0; i < 24 && sdf(target.x, target.y, target.z) < 0.7; i++) target.y += 0.5;
}

/** Barrels and crates from the snapshot: scenery that is not instanced. */
function looseProps(s: GameSnapshot | null): { x: number; y: number; z: number; r: number }[] {
  const list = [...(s?.objects ?? []), ...(s?.crates ?? [])];
  return list.map((o) => ({ ...o.position, r: 0.6 }));
}

/**
 * Drives a PerspectiveCamera through follow, free and cinematic modes with critically-damped
 * smoothing. Holds no DOM listeners; feed free-mode input through `applyInput`.
 */
export class CameraRig {
  private currentMode: CameraMode;
  private readonly springs: Record<Axis, DampState> = {
    tx: { value: 0, velocity: 0 },
    ty: { value: 0, velocity: 0 },
    tz: { value: 0, velocity: 0 },
    yaw: { value: 0, velocity: 0 },
    pitch: { value: 0.6, velocity: 0 },
    dist: { value: 20, velocity: 0 },
  };
  private readonly limits: PoseLimits;
  private readonly tracker: FollowTracker;
  private bounds: WorldBounds | null;
  private manualTarget: Point3 | null = null;
  private freePose: CameraPose;
  private shot: CinematicShot;
  private shotYaw = 0;
  private transitionLeft = 0;
  private needsSnap = true;
  private lastSnapshot: GameSnapshot | null = null;
  private enclosedFlag = false;
  private directed: number | null = null;
  private punchDeg = 0;
  private readonly baseFov: number;
  private readonly solver = new ViewSolver();
  private scenery: readonly Occluder[] = [];
  private readonly walk = new WalkCamera();
  private walking = false;
  private shotKind = '';
  /** Verifies the picture really on screen. */
  readonly watch = new ViewWatch();
  /** Fraction of the frame covered at the bottom by interface; directed shots sit above it. */
  bottomInset = 0;
  /** Blast shake; feed it with `addBlast`. Applied on top of the smoothed pose each frame. */
  readonly shake: CameraShake;
  private readonly shakeOut: ShakeOffset = { x: 0, y: 0, z: 0, roll: 0 };

  constructor(
    readonly camera: THREE.PerspectiveCamera,
    private readonly opts: CameraRigOptions = {},
  ) {
    this.currentMode = opts.mode ?? 'follow';
    this.baseFov = camera.fov;
    this.limits = { ...DEFAULT_LIMITS, ...opts.limits };
    this.bounds = opts.bounds ?? null;
    this.shake = new CameraShake(opts.shakeScale ?? 1);
    this.shot = opts.shot ?? { kind: 'overview', rate: 0.08 };
    this.tracker = new FollowTracker({
      explosionHold: opts.explosionHold ?? 1.5,
      snailLookHeight: 0.8,
    });
    this.freePose = this.pose();
  }

  /** Current mode. */
  get mode(): CameraMode {
    return this.currentMode;
  }

  /** The director's current shot (empty before the first). */
  get shotName(): string {
    return this.shotKind;
  }

  /** True when the follow camera had to pull in because the snail sits in a tight space. */
  get enclosed(): boolean {
    return this.enclosedFlag;
  }

  /** Switches mode; the camera blends smoothly from where it is. */
  setMode(mode: CameraMode): void {
    if (mode === this.currentMode) return;
    this.currentMode = mode;
    this.transitionLeft = this.opts.transitionDuration ?? 0.8;
    if (mode === 'free') this.freePose = this.pose();
    if (mode === 'cinematic') this.shotYaw = this.springs.yaw.value;
  }

  /** Overrides the follow target with a fixed point; null restores automatic tracking. */
  setTarget(target: Point3 | null): void {
    this.manualTarget = target ? { ...target } : null;
  }

  /** Selects the cinematic shot (takes effect immediately in cinematic mode). */
  setShot(shot: CinematicShot): void {
    this.shot = shot;
    this.shotYaw = this.springs.yaw.value;
  }

  /** Current smoothed pose (a copy). */
  pose(): CameraPose {
    const s = this.springs;
    return {
      target: { x: s.tx.value, y: s.ty.value, z: s.tz.value },
      yaw: s.yaw.value,
      pitch: s.pitch.value,
      distance: s.dist.value,
    };
  }

  /** The director driving follow mode, if any. */
  get director(): Director | null {
    return this.opts.director ?? null;
  }

  /** Briefly narrows the field of view by `degrees` (a blast's punch). */
  punch(degrees: number): void {
    this.punchDeg = Math.max(this.punchDeg, degrees);
  }

  /** Jumps to the desired pose on the next update, with no smoothing. */
  snap(): void {
    this.needsSnap = true;
  }

  /** Applies free-mode input; ignored in other modes. */
  applyInput(input: FreeCameraInput): void {
    if (this.currentMode !== 'free') return;
    const p = this.freePose;
    if (input.orbitDelta) {
      p.yaw += input.orbitDelta.x;
      p.pitch += input.orbitDelta.y;
    }
    if (input.panDelta) {
      const right = { x: -Math.sin(p.yaw), z: Math.cos(p.yaw) };
      const fwd = { x: -Math.cos(p.yaw), z: -Math.sin(p.yaw) };
      p.target.x += right.x * input.panDelta.x + fwd.x * input.panDelta.y;
      p.target.z += right.z * input.panDelta.x + fwd.z * input.panDelta.y;
    }
    if (input.zoomDelta) p.distance *= Math.exp(input.zoomDelta);
    clampPose(p, this.limits);
    if (this.bounds) clampPoint(p.target, this.bounds);
  }

  /**
   * Sets the free-mode pose directly (an authored view such as a snail's point of view); the
   * camera still glides to it with the free smoothing. Ignored in other modes. Unlike
   * `applyInput` it can also move the look-at point vertically.
   */
  setFreePose(pose: CameraPose): void {
    if (this.currentMode !== 'free') return;
    this.freePose = clonePose(pose);
    clampPose(this.freePose, this.limits);
    if (this.bounds) clampPoint(this.freePose.target, this.bounds);
  }

  /** Per-frame update for the render loop. */
  readonly updater: FrameUpdater = (dt, state) => this.update(dt, state);

  /** Advances the rig by `dt` seconds and writes the camera transform. */
  update(dt: number, state: RenderState | null): void {
    const snapshot = state?.snapshot ?? this.lastSnapshot;
    this.lastSnapshot = snapshot;
    if (snapshot && !this.bounds) this.bounds = boundsFromTerrain(snapshot.terrain, 20);
    const desired = this.desiredPose(dt, snapshot);
    // Follow/eye poses are already limited (occlusion may legitimately go closer than the minimum).
    const close = this.currentMode === 'follow' || this.currentMode === 'eye';
    clampPose(desired, close ? { ...this.limits, ...PLACEMENT_LIMITS } : this.limits);
    if (this.watch.wantsCut) {
      this.needsSnap = true;
      this.solver.reset();
    }
    this.advanceSprings(desired, dt);
    this.transitionLeft = Math.max(0, this.transitionLeft - dt);
    this.shake.update(dt);
    this.applyPunch(dt);
    this.applyToCamera();
    const live = this.currentMode === 'follow' && this.directed !== null && !this.walking;
    this.watch.check(this.camera.position, this.pose().target, live, dt);
  }

  private applyPunch(dt: number): void {
    if (this.punchDeg === 0 && this.camera.fov === this.baseFov) return;
    this.punchDeg = this.punchDeg < 0.05 ? 0 : this.punchDeg * Math.exp(-7 * dt);
    this.camera.fov = this.baseFov - this.punchDeg;
    this.camera.updateProjectionMatrix();
  }

  private smoothTime(): number {
    return this.baseSmoothTime() * Math.max(1, this.opts.panSlowdown ?? 1);
  }

  private baseSmoothTime(): number {
    const o = this.opts;
    if (this.transitionLeft > 0) return o.transitionSmoothTime ?? 0.6;
    if (this.currentMode === 'free') return o.freeSmoothTime ?? 0.12;
    if (this.currentMode === 'cinematic') return o.cinematicSmoothTime ?? 0.8;
    if (this.currentMode === 'follow' && this.directed !== null) return this.directed;
    return o.followSmoothTime ?? 0.35;
  }

  private desiredPose(dt: number, snapshot: GameSnapshot | null): CameraPose {
    if (this.currentMode === 'free') return clonePose(this.freePose);
    if (this.currentMode === 'cinematic') return this.cinematicPose(dt);
    if (this.currentMode === 'eye') return this.eyeModePose(dt, snapshot);
    return this.followPose(dt, snapshot);
  }

  private followPose(dt: number, snapshot: GameSnapshot | null): CameraPose {
    const shot = this.manualTarget ? null : this.directedPose(dt, snapshot);
    if (shot) return shot;
    this.directed = null;
    return this.followPoseFor(this.tracker.update(dt, snapshot));
  }

  private walkPose(dt: number, kind: string, snapshot: GameSnapshot | null): CameraPose | null {
    const { walkFollow, sdf } = this.opts;
    const id = snapshot?.turn.activeSnailId;
    const all = snapshot?.teams.flatMap((t) => t.snails) ?? [];
    const snail = all.find((n) => n.id === id);
    const was = this.walking;
    this.walking = !!(walkFollow && sdf && snail && kind === 'follow');
    if (!this.walking) return null;
    if (!was) this.walk.reset();
    this.shotKind = 'follow';
    this.enclosedFlag = false;
    this.directed = 0.15;
    const others = all.filter((n) => n.alive && n.id !== id).map((n) => n.position);
    return this.walk.update(dt, snail!, sdf!, others);
  }

  private directedPose(dt: number, snapshot: GameSnapshot | null): CameraPose | null {
    const sdf = this.opts.sdf;
    const lens = { fov: this.baseFov, aspect: this.camera.aspect };
    const currentYaw = this.springs.yaw.value;
    const frame = this.opts.director?.update(dt, snapshot, { lens, currentYaw, sdf });
    if (!frame) return null;
    this.directed = frame.smooth;
    const walked = this.walkPose(dt, frame.kind, snapshot);
    if (walked) return walked;
    if (frame.cut) this.needsSnap = true;
    // Framing shifts are part of the view that gets verified.
    const tall = 2 * Math.tan(THREE.MathUtils.degToRad(this.baseFov) / 2) * frame.pose.distance;
    frame.pose.target.y += (frame.headroom - this.bottomInset) * tall;
    if (!sdf) return frame.pose;
    liftOutOfRock(frame.pose.target, sdf);
    if (frame.kind !== this.shotKind) this.scenery = this.opts.occluders?.() ?? [];
    if (frame.cut) this.solver.reset();
    const maxScale = frame.kind === 'aim' ? 1.35 : undefined;
    // A picture that has gone bad is looked at again at once, not at the next re-check.
    if (this.watch.report && !this.watch.report.valid) this.solver.reset();
    const query = {
      subjects: frame.subjects,
      sdf,
      occluders: [...this.scenery, ...looseProps(snapshot)],
      lens,
      ...(this.bounds ? { bounds: this.bounds } : {}),
      ...(maxScale ? { maxScale } : {}),
      open: frame.kind === 'victory',
    };
    const turn = frame.turn > 0 ? frame.turn : Math.PI;
    // The solver only offers verified views, so nothing here pulls the lens towards a wall.
    const pose = this.solver.solve(frame.kind, frame.pose, query, turn, dt).pose;
    this.shotKind = frame.kind;
    this.enclosedFlag = !judgeView(pose, query).valid;
    this.watch.aim(pose, query);
    return pose;
  }

  private followPoseFor(focus: FollowFocus | null): CameraPose {
    const cur = this.pose();
    const target = this.manualTarget ?? focus?.point ?? cur.target;
    const yaw =
      !this.manualTarget && focus?.facing != null
        ? yawBehindFacing(focus.facing) + (this.opts.followYawOffset ?? 0)
        : cur.yaw;
    const pose = {
      target: { ...target },
      yaw,
      pitch: this.opts.followPitch ?? 0.45,
      distance: this.opts.followDistance ?? 9,
    };
    return this.avoidRock(pose);
  }

  /** Raises/pulls in a pose so the camera is not behind rock; records whether it was enclosed. */
  private avoidRock(pose: CameraPose): CameraPose {
    const sdf = this.opts.sdf;
    if (!sdf) return pose;
    clampPose(pose, this.limits);
    const r = resolveOcclusion(pose, sdf, {
      maxPitch: this.limits.maxPitch,
      ...this.opts.occlusion,
    });
    this.enclosedFlag = r.enclosed;
    return r.pose;
  }

  /** Snail-eye view: from just ahead of the active snail's eyes; other focuses use follow. */
  private eyeModePose(dt: number, snapshot: GameSnapshot | null): CameraPose {
    const focus = this.tracker.update(dt, snapshot);
    if (this.manualTarget || !focus || focus.kind !== 'snail' || focus.facing == null) {
      return this.followPoseFor(focus);
    }
    this.enclosedFlag = false;
    return eyePose(focus.point, yawBehindFacing(focus.facing));
  }

  private cinematicPose(dt: number): CameraPose {
    this.shotYaw += this.shot.rate * dt;
    const b = this.bounds;
    if (this.shot.kind === 'orbit') {
      return {
        target: { ...this.shot.center },
        yaw: this.shotYaw,
        pitch: this.shot.pitch,
        distance: this.shot.distance,
      };
    }
    const min = b?.min ?? { x: -50, y: 0, z: -50 };
    const max = b?.max ?? { x: 50, y: 40, z: 50 };
    const extent = this.shot.extent ?? Math.max(max.x - min.x, max.z - min.z);
    const halfFov = THREE.MathUtils.degToRad(this.camera.fov) / 2;
    return {
      target: { x: (min.x + max.x) / 2, y: min.y + (max.y - min.y) * 0.25, z: (min.z + max.z) / 2 },
      yaw: this.shotYaw,
      pitch: 0.65,
      distance: (extent * 0.6) / Math.tan(halfFov),
    };
  }

  private advanceSprings(desired: CameraPose, dt: number): void {
    const s = this.springs;
    const goal: Record<Axis, number> = {
      tx: desired.target.x,
      ty: desired.target.y,
      tz: desired.target.z,
      yaw: unwrapAngle(desired.yaw, s.yaw.value),
      pitch: desired.pitch,
      dist: desired.distance,
    };
    if (this.needsSnap) {
      this.needsSnap = false;
      for (const a of AXES) s[a] = { value: goal[a], velocity: 0 };
      return;
    }
    const t = this.watch.hurrying ? HASTE : this.smoothTime();
    const step = clamp(dt, 0, 0.25);
    for (const a of AXES) {
      const from = s[a].value;
      dampStep(s[a], goal[a], t, step);
      // Only a cut may move fast: an eased move never whips round or lunges.
      if (this.directed === null || this.currentMode !== 'follow') continue;
        if (this.watch.hurrying) continue;
      const limit = MAX_SPEED[a] * step;
      s[a].value = clamp(s[a].value, from - limit, from + limit);
    }
  }

  private applyToCamera(): void {
    const pose = this.pose();
    clampPose(pose, { ...this.limits, ...PLACEMENT_LIMITS });
    let pos = poseToPosition(pose);
    if (this.bounds) clampPoint(pos, this.bounds);
    const { heightAt, groundClearance, sdf } = this.opts;
    if (sdf && this.currentMode !== 'cinematic') pos = pullOutOfRock(pose.target, pos, sdf);
    if (heightAt) pos.y = Math.max(pos.y, heightAt(pos.x, pos.z) + (groundClearance ?? 1));
    this.camera.position.set(pos.x, pos.y, pos.z);
    this.camera.lookAt(pose.target.x, pose.target.y, pose.target.z);
    if (this.shake.level > 0) {
      const o = this.shake.sample(this.shakeOut);
      this.camera.position.x += o.x;
      this.camera.position.y += o.y;
      this.camera.position.z += o.z;
      this.camera.rotateZ(o.roll);
    }
  }
}
