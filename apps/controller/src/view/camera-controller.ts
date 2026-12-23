import type { GameSnapshot } from '@snails/core';
import type { CameraMode, CameraPose, FreeCameraInput } from '@snails/render';
import { CameraModeMachine } from './camera-modes';
import type { ViewCameraMode } from './camera-modes';
import { aimPose, applyFreeInput, blendPose, inputToward } from './camera-math';

/** What the player has aimed locally. */
export interface LocalAim {
  angle?: number | undefined;
  facing?: number | undefined;
  zoom?: number | undefined;
}

/** Time to ease from the previous view into the aim view (ms). */
const EASE_MS = 350;

/** The slice of `CameraRig` this controller drives. */
export interface RigLike {
  readonly mode: CameraMode;
  setMode(mode: CameraMode): void;
  setTarget(target: null): void;
  pose(): CameraPose;
  applyInput(input: FreeCameraInput): void;
  setFreePose(pose: CameraPose): void;
}

/**
 * Glue between {@link CameraModeMachine} and the render `CameraRig`. Follow mode is the rig's own
 * (it tracks the active snail, then the projectile and a lingering explosion). Aim and free use
 * the rig's free mode: aim sets its free pose each frame to the snail's point-of-view pose, free applies
 * gesture input. A local mirror of the free pose lets targets be expressed as pose deltas.
 */
export class CameraController {
  private readonly machine = new CameraModeMachine();
  private mirror: CameraPose | null = null;
  private applied: ViewCameraMode | null = null;
  private snapshot: GameSnapshot | null = null;
  private readonly previews = new Map<string, number>();
  private localAim: LocalAim | null = null;
  private framing = 1;
  /** Easing into the aim view: the pose left behind and when (ms). */
  private easing: { from: CameraPose; at: number } | null = null;
  private readonly listeners = new Set<(mode: ViewCameraMode) => void>();

  constructor(
    private readonly rig: RigLike,
    private readonly now: () => number = () => performance.now(),
  ) {}

  /** Current mode. */
  get mode(): ViewCameraMode {
    return this.machine.mode;
  }

  /** Subscribes to mode changes; returns an unsubscribe function. */
  onModeChange(fn: (mode: ViewCameraMode) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** `turnStart` received: follow the new active snail. */
  turnStart(): void {
    this.previews.clear();
    this.emitAfter(() => this.machine.turnStart());
  }

  /** Called by the controls while the local player is aiming. */
  setAiming(aiming: boolean): void {
    this.emitAfter(() => this.machine.setAiming(aiming));
  }

  /** Latches the aim camera on or off (the Aim button; an aim drag also latches it). */
  setAimLatched(latched: boolean): void {
    this.emitAfter(() => this.machine.setAimLatched(latched));
  }

  /** Local aim overriding relayed previews; null to use the snapshot/preview. */
  setLocalAim(aim: LocalAim | null): void {
    this.localAim = aim;
  }

  /** Zoom applied on top of the player's own, for the shape of the screen. */
  setFraming(zoom: number): void {
    this.framing = zoom;
  }

  /** Remembers the latest relayed aim of a snail. */
  aimPreview(snailId: string, angle: number): void {
    this.previews.set(snailId, angle);
  }

  /** Feeds a snapshot (positions for aim mode, projectiles for auto-follow). */
  onSnapshot(snapshot: GameSnapshot): void {
    this.snapshot = snapshot;
    this.emitAfter(() => this.machine.setProjectileInFlight(snapshot.projectiles.length > 0));
  }

  /** Manual toggle button. */
  cycle(): void {
    this.emitAfter(() => this.machine.cycle());
  }

  /** Applies gesture input; a gesture outside free mode switches to it first. */
  gesture(input: FreeCameraInput): void {
    this.emitAfter(() => this.machine.enterFree());
    this.sync();
    this.drive(input);
  }

  /** Free camera jump to a world position (minimap tap). */
  jumpTo(x: number, z: number): void {
    this.emitAfter(() => this.machine.enterFree());
    this.sync();
    const m = this.mirror;
    if (m) this.drive(inputToward(m, { ...m, target: { x, y: m.target.y, z } }));
  }

  /** Per-frame update (call before the rig updates): syncs the rig mode and steers aim mode. */
  update(): void {
    this.sync();
    if (this.machine.mode !== 'aim' || !this.mirror) return;
    const target = this.aimTarget();
    if (!target) return;
    const e = this.easing;
    const t = e ? (this.now() - e.at) / EASE_MS : 1;
    if (t >= 1) this.easing = null;
    const pose = e && t < 1 ? blendPose(e.from, target, t * t * (3 - 2 * t)) : target;
    this.rig.setFreePose(pose);
    this.mirror = pose;
  }

  private aimTarget(): CameraPose | null {
    const snap = this.snapshot;
    if (!snap) return null;
    const id = snap.turn.activeSnailId;
    for (const team of snap.teams) {
      const s = team.snails.find((x) => x.id === id);
      if (!s) continue;
      const local = this.localAim;
      const angle = local?.angle ?? this.previews.get(s.id) ?? s.aim?.angle ?? 0;
      const zoom = (local?.zoom ?? 1) * this.framing;
      return aimPose(s.position, local?.facing ?? s.facing, angle, zoom);
    }
    return null;
  }

  private drive(input: FreeCameraInput): void {
    if (!this.mirror) return;
    this.rig.applyInput(input);
    this.mirror = applyFreeInput(this.mirror, input);
  }

  private sync(): void {
    const mode = this.machine.mode;
    if (mode === this.applied) return;
    this.easing = mode === 'aim' ? { from: this.rig.pose(), at: this.now() } : null;
    this.applied = mode;
    if (mode === 'follow' || mode === 'eye') {
      this.rig.setTarget(null);
      this.rig.setMode(mode);
      this.mirror = null;
    } else {
      this.rig.setMode('free');
      this.mirror ??= this.rig.pose();
    }
  }

  private emitAfter(change: () => ViewCameraMode): void {
    const before = this.machine.mode;
    const after = change();
    if (after !== before) for (const fn of this.listeners) fn(after);
  }
}
