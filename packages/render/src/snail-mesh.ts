import * as THREE from 'three';
import { ShellExtras } from './research/shell-extras.js';
import { lookKey, type ShellMaterialKind } from './research/shell-look.js';
import { SnailAssets, canvasLabelFactory, type LabelTextureFactory } from './snail-assets.js';
import { ActiveMarker } from './snail/active-marker.js';
import { setGhost, setSolidMaterial } from './snail/ghost.js';
import { damageForRatio, easeDamage } from './snail/crack-damage.js';
import { applyFloat, poseDeathRig } from './snail/death-rig.js';
import {
  DeathTracker,
  deadShellDamage,
  drownFloat,
  isDrowned,
  type DeathState,
} from './snail/death-sequence.js';
import { defaultHat, type HatId } from './snail/hats/index.js';
import { wearHat, updateHat } from './snail/hat-wear.js';
import { LabelStack, LABEL_BAR_HALF_H, PLATE_H, plateScaleFor } from './snail/labels.js';
import { Performer } from './snail/performer.js';
import { poseRig } from './snail/pose-rig.js';
import { buildRig, type SnailRig } from './snail/rig.js';
import type { ExpressionKind, SnailExpression } from './snail/snail-expression.js';
import type { SnailAnimator } from './snail/snail-anim.js';
import { hashShellSeed } from './snail/shell-geometry.js';
import { shellDamageUniform, shellTierUniforms } from './snail/shell-material.js';
import { shellPatternForTeam } from './snail/shell-pattern.js';
import { FLAT_SEAT, computeSeat, type Seat, type SurfaceSampler } from './snail/seating.js';
import { teamSlot } from './style/team-glyphs.js';
import { advanceTierTransition, beginTierTransition, tierOfKind } from './snail/shell-tier.js';
import { MAX_TILT, dampTilt, tiltQuaternion } from './snail/terrain-tilt.js';
import type { SnailView } from './snail-view.js';

export { LABEL_BAR_HALF_H, PLATE_H, PLATE_W, plateScaleFor } from './snail/labels.js';
export type { SnailRig } from './snail/rig.js';

/** Cosmetic size of the snail on screen; physics is unaffected. */
export const SNAIL_SCALE = 1.25;

/** A world point worth watching (an airborne projectile) and its velocity. */
export interface Threat {
  position: { x: number; y: number; z: number };
  velocity: { x: number; y: number; z: number };
}

/** A chunky, lovable snail with a patterned team shell, health bar, name tag and hat. */
export class SnailMesh {
  /** Root group, positioned at the snail. */
  readonly group = new THREE.Group();
  /** Parent of the body and ring: tilts the snail onto the ground normal (foot is the pivot). */
  readonly tiltGroup = new THREE.Group();
  /** Rotated by facing; holds body, shell and head. */
  readonly bodyGroup = new THREE.Group();
  /**
   * Called right before the bar's world matrix is computed each frame, so the bar can face the
   * camera at its final pose for the frame (set by SnailLayer).
   */
  billboard: (() => void) | null = null;
  /** Animation hooks (named child objects of the rig). */
  readonly rig: SnailRig;
  /** Soft blob on the ground under the snail (follows the ground tilt, hidden when dead). */
  readonly contactShadow: THREE.Mesh;
  private readonly labels: LabelStack;
  private readonly marker: ActiveMarker;
  private ghost = false;
  /** Set for the winners on the victory card: no health bar or name tag over them. */
  unlabelled = false;
  /** False once the snail has been retired and only its shell remains. */
  alive = true;
  private readonly performer: Performer;
  private readonly assets: SnailAssets;
  /** Team id of the last applied view (used to fan team-wide reactions out). */
  teamId = '';
  private readonly tiltTarget = new THREE.Quaternion();
  /** Ground normal under the foot set by the layer each frame; null = upright. */
  groundNormal: { x: number; y: number; z: number } | null = null;
  /** Terrain height probe set by the layer; null = sit flat. */
  surface: SurfaceSampler | null = null;
  private readonly seat: Seat = { ...FLAT_SEAT };
  /** Projectiles to watch, set by the layer each frame. */
  threats: readonly Threat[] = [];
  /** Overrides the hat the view asks for (null = use the view or the default). */
  hatOverride: HatId | null = null;
  /** Reduced motion: no fidgets or bouncing. */
  calm = false;
  private readonly hatKey: string;
  private shellRoughness = 0.5;
  private damage = 0;
  private damageTarget = 0;
  private ownShell: THREE.MeshToonMaterial | null = null;
  private pattern: number;
  private materialKind: ShellMaterialKind | null = null;
  private extras: ShellExtras | null = null;
  private appliedLook = '';
  private baseColour: number;
  private readonly death = new DeathTracker();
  private deathState: DeathState = { phase: 'alive', progress: 0, justDied: false };
  private drownedFlag = false;
  private deadTime = 0;
  private readonly floatPhase: number;
  /** Water surface height used to detect and float drowned shells (null = unknown). */
  waterLevel: number | null = null;
  /** Called once when a watched snail dies, with its world position (spawns the puff). */
  onDied: ((at: THREE.Vector3) => void) | null = null;

  /**
   * @param shellColour - Team shell colour as a hex number.
   * @param assets - Shared geometries/materials (a private set is made when omitted).
   * @param labelFactory - Name-tag texture factory.
   * @param shellSeed - Seed of the procedural shell shape.
   * @param pattern - Shell pattern id (team slot; wrapped into range).
   */
  constructor(
    shellColour = 0xc98b4a,
    assets: SnailAssets = new SnailAssets(),
    labelFactory: LabelTextureFactory = canvasLabelFactory,
    shellSeed = 0,
    pattern = 0,
  ) {
    this.assets = assets;
    this.performer = new Performer(shellSeed);
    this.baseColour = shellColour;
    this.floatPhase = (hashShellSeed(shellSeed, 'float') % 1000) / 1000;
    this.hatKey = `${shellSeed}`;
    this.pattern = shellPatternForTeam(pattern);
    const shell = new THREE.Mesh(assets.shellGeometry(shellSeed), this.shellMaterialNow());
    this.rig = buildRig(assets, shell, shellSeed);
    this.bodyGroup.add(this.rig.squash);
    this.marker = new ActiveMarker(assets.marker);
    this.labels = new LabelStack(assets.labels, labelFactory);
    this.labels.barGroup.add(this.marker.arrow);
    this.barGroup.updateMatrixWorld = (force?: boolean): void => {
      this.billboard?.();
      THREE.Object3D.prototype.updateMatrixWorld.call(this.barGroup, force);
    };
    this.contactShadow = new THREE.Mesh(assets.contactGeometry, assets.contactMat);
    this.contactShadow.name = 'contact-shadow';
    this.contactShadow.renderOrder = 1;
    this.contactShadow.scale.setScalar(SNAIL_SCALE);
    this.bodyGroup.scale.setScalar(SNAIL_SCALE);
    this.tiltGroup.add(this.contactShadow, this.bodyGroup);
    // The ring follows the ground itself, so it sits outside the tilted group.
    this.group.add(this.tiltGroup, this.marker.ring, this.barGroup, this.nameTag);
  }

  /** Billboarded group holding the health bar. */
  get barGroup(): THREE.Group {
    return this.labels.barGroup;
  }
  get barFill(): THREE.Mesh {
    return this.labels.barFill;
  }
  /** Light halo behind the bar, visible for the active snail. */
  get barHalo(): THREE.Mesh {
    return this.labels.barHalo;
  }
  /** Team shape pip beside the bar (colour-blind-safe team cue). */
  get pip(): THREE.Mesh {
    return this.labels.pip;
  }
  get nameTag(): THREE.Sprite {
    return this.labels.nameTag;
  }
  /** Ground ring shown under the active snail. */
  get highlight(): THREE.Mesh {
    return this.marker.ring;
  }
  /** Body animation state (crawl, idle, aim, jump, hurt, retreat). */
  get animator(): SnailAnimator {
    return this.performer.animator;
  }
  /** Face state (blink and event reactions). */
  get expression(): SnailExpression {
    return this.performer.expression;
  }

  private shellMaterialNow(): THREE.MeshToonMaterial {
    const old = this.ownShell;
    this.ownShell = this.assets.ownedShellMaterial(
      this.baseColour,
      this.pattern,
      this.materialKind,
      this.damage,
    );
    if (old) old.dispose();
    return this.ownShell;
  }

  private refreshShellMaterial(): void {
    setSolidMaterial(this.rig.shell, this.shellMaterialNow());
  }

  /** Enables or disables shadow casting on the body and shell (not labels or bars). */
  setCastShadow(on: boolean): void {
    this.rig.squash.traverse((o) => {
      if (o instanceof THREE.Mesh) o.castShadow = on && /^(snail-|stalk|hat-)/.test(o.name);
    });
  }

  /**
   * Scales the health bar and name tag by `factor` (1 = base size) and re-stacks them above
   * the snail (plus any declutter lift), so they keep a readable on-screen size at distance.
   */
  setLabelScale(factor: number): void {
    this.labels.setScale(factor);
  }

  /** Lifts the bar and name-tag stack by `metres` (declutter); persists across rescaling. */
  setLabelLift(metres: number): void {
    this.labels.setLift(metres);
  }

  /** Shows or hides the health number (hidden when it would be too small to read). */
  setNumberShown(on: boolean): void {
    this.labels.setNumberShown(on);
  }

  /** Current declutter lift in metres. */
  get labelLift(): number {
    return this.labels.liftMetres;
  }

  /** Current label scale factor. */
  get labelScale(): number {
    return this.labels.scale;
  }

  /** Sets the shell tint as a hex number. */
  setColour(hex: number): void {
    this.baseColour = hex;
    this.refreshShellMaterial();
  }

  /** Sets the shell pattern (team slot, wrapped into range). */
  setPattern(pattern: number): void {
    const p = shellPatternForTeam(pattern);
    if (p === this.pattern) return;
    this.pattern = p;
    this.refreshShellMaterial();
  }

  /** Current shell pattern id. */
  get patternId(): number {
    return this.pattern;
  }

  /** Current shell tint as a hex number (damage darkening excluded). */
  get colour(): number {
    return this.baseColour;
  }

  /**
   * Sets the target shell damage (0 = intact, 1 = destroyed). Cracks ease toward it over ~0.5 s
   * in {@link animate}; the first call snaps nothing, pass `snap` to jump immediately.
   */
  setShellDamage(damage: number, snap = false): void {
    const d = Math.min(1, Math.max(0, damage));
    this.shellRoughness = 0.5 + d * 0.5;
    this.damageTarget = d;
    if (snap) this.writeDamage(d);
  }

  private writeDamage(d: number): void {
    this.damage = d;
    if (this.ownShell) shellDamageUniform(this.ownShell).value = d;
  }

  /** Current shell roughness (exposed for tests). */
  get roughness(): number {
    return this.shellRoughness;
  }

  /** Starts a cosmetic reaction (squint, wide eyes, retracted stalks, cheer...). */
  react(kind: ExpressionKind, strength = 1): void {
    this.expression.trigger(kind, strength);
    if (kind === 'hit') this.animator.hit(strength);
  }

  /**
   * Advances the body animation and the expression by `dt` seconds for the latest view `v` and
   * poses the rig. Motion facts come from position deltas, so interpolated views work too.
   */
  animate(dt: number, v: SnailView): void {
    this.extras?.update(dt);
    this.deathState = this.death.update(v.alive, dt);
    if (this.deathState.justDied) this.onDied?.(this.group.position);
    // Not the mesh's material: that is a plain stand-in while the snail is see-through.
    if (this.ownShell) advanceTierTransition(shellTierUniforms(this.ownShell), dt);
    this.labels.update(dt);
    const plate = plateScaleFor(this.labelScale) / this.labelScale;
    const arrowY = LABEL_BAR_HALF_H + (v.isActive ? PLATE_H * plate : 0) + 0.34;
    this.marker.update(dt, arrowY, this.calm);
    this.updateTilt(dt, v);
    this.updateSeat(dt, v);
    const health = v.maxHealth > 0 ? v.health / v.maxHealth : 1;
    const dying = this.deathState.phase !== 'alive';
    const dmg = damageForRatio(health);
    this.setShellDamage(dying ? deadShellDamage(dmg) : dmg);
    if (this.damage !== this.damageTarget) {
      this.writeDamage(easeDamage(this.damage, this.damageTarget, dt));
    }
    const frame = this.performer.perform(dt, v, {
      position: this.group.position,
      threats: this.threats,
      calm: this.calm,
    });
    updateHat(this.rig, dt, frame.time);
    if (dying) this.poseDeath(dt, v);
    else {
      this.clearDeathPose();
      poseRig(this.rig, this.assets, frame);
    }
  }

  private clearDeathPose(): void {
    const r = this.rig;
    if (r.body.visible && r.head.visible && r.head.scale.x === 1) return;
    poseDeathRig(r, { phase: 'alive', progress: 0, justDied: false });
  }

  /** Eases the tilt group towards the ground normal (upright when airborne or dead). */
  private updateTilt(dt: number, v: SnailView): void {
    const on = v.alive && v.grounded !== false && this.deathState.phase === 'alive';
    tiltQuaternion(on ? this.groundNormal : null, MAX_TILT, this.tiltTarget);
    dampTilt(this.tiltGroup.quaternion, this.tiltTarget, dt);
  }

  /** Settles the foot onto the terrain and drapes the marker ring over it. */
  private updateSeat(dt: number, v: SnailView): void {
    const on = v.alive && v.grounded !== false ? this.surface : null;
    const target = on
      ? computeSeat(on, v.position, v.facing, this.tiltGroup.quaternion, SNAIL_SCALE)
      : FLAT_SEAT;
    const k = dt > 0 ? 1 - Math.exp(-14 * dt) : 1;
    for (const key of ['lift', 'tail', 'nose', 'left', 'right'] as const) {
      this.seat[key] += (target[key] - this.seat[key]) * k;
    }
    this.tiltGroup.position.y = this.seat.lift;
    const { tail, nose, left, right } = this.seat;
    this.rig.uniforms.uSeat.value.set(tail, nose, left, right);
    this.marker.drape(dt, this.surface, v.position);
  }

  /** Marks the death as a drowning (from a `snailDrowned` event). */
  markDrowned(): void {
    this.drownedFlag = true;
  }

  /** Death sequence phase, for tests. */
  get deathPhase(): DeathState['phase'] {
    return this.deathState.phase;
  }

  /** Poses the dying body, then floats a drowned shell on the water. */
  private poseDeath(dt: number, v: SnailView): void {
    const r = this.rig;
    poseDeathRig(r, this.deathState);
    r.squash.scale.set(1, 1, 1);
    r.squash.position.set(0, 0, 0);
    r.squash.rotation.set(0, 0, 0);
    r.shell.rotation.z = 0;
    this.deadTime += dt;
    const w = this.waterLevel;
    const off =
      w !== null && isDrowned(this.drownedFlag, v.position.y, w)
        ? drownFloat(v.position.y, w, this.deadTime, this.floatPhase)
        : null;
    applyFloat(this.bodyGroup, r.squash, off);
  }

  /** Applies a view: transform, colour, facing, health, name, active and dead state. */
  apply(v: SnailView): void {
    this.group.position.set(v.position.x, v.position.y, v.position.z);
    this.teamId = v.teamId;
    this.bodyGroup.rotation.y = v.facing;
    if (v.colour !== this.baseColour) this.setColour(v.colour);
    const slot = teamSlot(v.colour, v.teamIndex);
    this.setPattern(slot);
    // Hidden while its own player looks out of it.
    this.bodyGroup.visible = v.bare !== true;
    if (this.ghost !== (v.ghost === true)) {
      this.ghost = v.ghost === true;
      setGhost(this.bodyGroup, this.ghost);
    }
    this.contactShadow.rotation.y = v.facing;
    this.contactShadow.visible = v.alive && v.grounded !== false && v.bare !== true;
    this.alive = v.alive;
    const tagged = v.alive && v.bare !== true && !this.unlabelled;
    this.barGroup.visible = tagged;
    this.nameTag.visible = tagged && v.isActive;
    this.marker.set(tagged && v.isActive, v.colour);
    this.labels.set(v.health, v.maxHealth, v.colour, slot, v.name, v.alive && v.isActive);
    wearHat(this.rig, this.assets, this.hatOverride ?? v.hat ?? defaultHat(this.hatKey));
    this.applyResearch(v);
  }

  /** Applies the team's research look (material, attachments, glow) and the shimmer flag. */
  private applyResearch(v: SnailView): void {
    const r = v.research;
    const kind = r?.look.material ?? null;
    if (kind !== this.materialKind) {
      this.materialKind = kind;
      if (this.ownShell) beginTierTransition(shellTierUniforms(this.ownShell), tierOfKind(kind));
    }
    // Created eagerly: the team decal shows even without research.
    if (!this.extras) {
      this.extras = new ShellExtras(this.rig.shell.geometry);
      this.rig.shell.add(this.extras.group);
    }
    const key = r ? lookKey(r.look) : '';
    if (key !== this.appliedLook) {
      this.appliedLook = key;
      if (r) this.extras.setLook(r.look);
    }
    this.extras.setTeam(teamSlot(v.colour, v.teamIndex), v.colour);
    this.extras.setShimmer(v.alive && r?.researching === true);
  }

  /** Decoration of the shell (decal, research attachments); null before the first view. */
  get shellExtras(): ShellExtras | null {
    return this.extras;
  }

  /** Health bar fill fraction (0..1), for tests. */
  get healthFraction(): number {
    return this.barFill.visible ? this.barFill.scale.x : 0;
  }

  /** Frees per-snail resources; shared assets are freed by their owner. */
  dispose(): void {
    this.labels.dispose();
    this.marker.dispose();
    this.ownShell?.dispose();
    setGhost(this.bodyGroup, false);
    (this.rig.body.material as THREE.Material).dispose();
    this.extras?.dispose();
    this.group.removeFromParent();
  }
}
