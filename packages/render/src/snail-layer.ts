import * as THREE from 'three';
import type { SdfGrid, SimEvent } from '@snails/core';
import type { FrameUpdater, RenderState } from './render-loop.js';
import { SnailAssets, canvasLabelFactory, type LabelTextureFactory } from './snail-assets.js';
import { labelExtent, type LabelExtent } from './label-extent.js';
import { declutterLabels, type LabelBox } from './label-declutter.js';
import { hashShellSeed } from './snail/shell-geometry.js';
import type { QualityTier } from './quality.js';
import type { ResearchVisuals } from './research/research-visuals.js';
import { SnailMesh } from './snail-mesh.js';
import { reactionsForEvent, scareStrength } from './snail/snail-expression.js';
import { FlowerAssets, createFlower } from './snail/death-flower.js';
import { ShellDebris, crossingFragmentCount, hitFragmentCount } from './snail/shell-debris.js';
import { crackStateFor } from './snail/crack-damage.js';
import { StepSmoother } from './snail/step-smoothing.js';
import { footPosition, groundNormalAt } from './snail/terrain-tilt.js';
import { SteepHintFade } from './terrain/steep-hint.js';
import { snailViewsFromSnapshot, type SnailView } from './snail-view.js';
import { surfaceSampler, type SurfaceSampler } from './snail/seating.js';
import type { HatId } from './snail/hats/index.js';
import { ShotTracker } from './snail/shot-tracker.js';
import type { Reaction } from './snail/snail-expression.js';

/** Camera distance (m) at which labels have their base size. */
export const LABEL_REF_DISTANCE = 22;
/** Largest label scale factor (caps size for very distant snails). */
export const LABEL_MAX_SCALE = 3.2;
/** Smallest label scale factor (keeps close-up labels from vanishing). */
export const LABEL_MIN_SCALE = 0.45;

/** Height of the health digits (m at label scale 1) and the smallest readable size in pixels. */
const NUMBER_HEIGHT = 0.2;
const NUMBER_MIN_PX = 11;

/** Fastest the drawn snail slides towards its seat on a slope (m/s): no snapping. */
const MAX_SEAT_SPEED = 1.2;

/** Label scale giving a roughly constant on-screen size: proportional to distance (clamped). */
export function labelScaleForDistance(distance: number): number {
  return Math.min(LABEL_MAX_SCALE, Math.max(LABEL_MIN_SCALE, distance / LABEL_REF_DISTANCE));
}

/** Options for SnailLayer. */
export interface SnailLayerOptions {
  /** Name-tag texture factory (inject a fake in Node tests). */
  labelFactory?: LabelTextureFactory;
  /** Camera that health bars face; bars face +Z when absent. */
  camera?: THREE.Camera;
  /** Maps render state to snail views (default: raw snapshot, no interpolation). */
  selectViews?: (state: RenderState) => SnailView[];
  /** Quality tier: picks the snail level of detail and toon variant (default high). */
  tier?: QualityTier;
  /** Snail bodies cast shadows (default false). */
  shadows?: boolean;
  /** Research feedback source: shell looks and shimmer flags per team. */
  research?: ResearchVisuals;
  /** Hat chosen for a snail id (null/undefined = default hat). */
  hatOf?: HatLookup;
  /** Reduced motion: no idle fidgets or bouncing markers. Defaults to the OS preference. */
  reducedMotion?: boolean;
}

/** Looks up the hat a player picked for a snail. */
export type HatLookup = (snailId: string) => HatId | null | undefined;

const prefersReducedMotion = (): boolean =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Owns all snail meshes; keeps them in sync with a list of snail views by id. */
export class SnailLayer {
  /** Attach this to `roots.entities`. */
  readonly group = new THREE.Group();
  /** Loop-compatible updater: syncs from the render state each frame. */
  readonly updater: FrameUpdater;
  /** Shell fragments and critical smoke; attach next to `group` (kept separate from snail meshes). */
  readonly debrisGroup: THREE.Group;
  private readonly meshes = new Map<string, SnailMesh>();
  private readonly assets: SnailAssets;
  private readonly labelFactory: LabelTextureFactory;
  private camera: THREE.Camera | null;
  private readonly debris: ShellDebris;
  private readonly flowers = new Map<string, THREE.Group>();
  private readonly flowerAssets = new FlowerAssets();
  private readonly lastDied = new Map<string, { x: number; y: number; z: number }>();
  private waterLevel: number | null = null;
  private terrain: SdfGrid | null = null;
  private readonly ratios = new Map<string, number>();
  private readonly offsets = new Map<string, SnailView['position']>();
  private readonly steps = new StepSmoother();
  private readonly maxHealths = new Map<string, number>();

  /** Creates an empty layer. */
  private shadows: boolean;
  private hatLookup: HatLookup | null;
  private readonly calm: boolean;
  private readonly shots = new ShotTracker();
  private readonly steep = new SteepHintFade();
  /** True during intros, chases and replays: climbing advice is only for live steering. */
  quiet = false;

  constructor(opts: SnailLayerOptions = {}) {
    this.assets = new SnailAssets(opts.tier ? { tier: opts.tier } : {});
    this.labelFactory = opts.labelFactory ?? canvasLabelFactory;
    this.camera = opts.camera ?? null;
    this.shadows = opts.shadows ?? false;
    this.hatLookup = opts.hatOf ?? null;
    this.calm = opts.reducedMotion ?? prefersReducedMotion();
    this.group.name = 'snails';
    this.debris = new ShellDebris(opts.tier ?? 'high');
    this.debrisGroup = this.debris.group;
    const select = opts.selectViews ?? ((s: RenderState) => snailViewsFromSnapshot(s.snapshot));
    const research = opts.research;
    this.updater = (dt, state) => {
      if (!state) return;
      const views = select(state);
      this.threats = state.snapshot.projectiles ?? [];
      if (research) for (const v of views) v.research = research.get(v.teamId);
      this.sync(views, dt);
    };
  }

  /** Enables or disables shadow casting on all existing and future snail meshes. */
  setShadows(on: boolean): void {
    this.shadows = on;
    for (const mesh of this.meshes.values()) mesh.setCastShadow(on);
  }

  /** Sets the (live, carvable) terrain grid that snails tilt to; null = always upright. */
  setTerrain(grid: SdfGrid | null): void {
    this.terrain = grid;
    this.surface = grid ? surfaceSampler((p) => grid.isSolid(p)) : null;
  }

  private surface: SurfaceSampler | null = null;

  /** Sets the water surface height (drowned shells float there); null = unknown. */
  setWaterLevel(y: number | null): void {
    this.waterLevel = y;
    for (const mesh of this.meshes.values()) mesh.waterLevel = y;
  }

  /** Shows a flower at the last shell of each eliminated team, and removes stale ones. */
  private syncFlowers(views: readonly SnailView[]): void {
    const teams = new Map<string, SnailView[]>();
    for (const v of views) teams.set(v.teamId, [...(teams.get(v.teamId) ?? []), v]);
    for (const [teamId, vs] of teams) {
      const out = vs.every((v) => !v.alive);
      const last = this.lastDied.get(teamId) ?? vs[vs.length - 1]?.position;
      let flower = this.flowers.get(teamId);
      if (!out || !last) {
        if (flower) {
          flower.removeFromParent();
          this.flowers.delete(teamId);
        }
        continue;
      }
      if (!flower) {
        flower = createFlower(this.flowerAssets);
        this.flowers.set(teamId, flower);
        this.group.add(flower);
      }
      flower.position.set(last.x + 0.35, last.y, last.z);
    }
    for (const [teamId, flower] of this.flowers) {
      if (teams.has(teamId)) continue;
      flower.removeFromParent();
      this.flowers.delete(teamId);
    }
  }

  /** Sets how hats are chosen per snail (lobby selection); null restores the defaults. */
  setHatOf(lookup: HatLookup | null): void {
    this.hatLookup = lookup;
  }

  private threats: NonNullable<RenderState['snapshot']>['projectiles'] = [];

  /** Sets the camera that health bars billboard towards. */
  setCamera(camera: THREE.Camera | null): void {
    this.camera = camera;
  }

  /** Number of live meshes. */
  get size(): number {
    return this.meshes.size;
  }

  /** World positions (chest height) of a team's living snails. */
  livingPositions(teamId: string): THREE.Vector3[] {
    const out: THREE.Vector3[] = [];
    for (const mesh of this.meshes.values()) {
      if (mesh.teamId !== teamId || !mesh.bodyGroup.visible) continue;
      out.push(mesh.group.position.clone().add(new THREE.Vector3(0, 0.5, 0)));
    }
    return out;
  }

  /** Mesh for a snail id, if present. */
  get(id: string): SnailMesh | undefined {
    return this.meshes.get(id);
  }

  /** No name tags or health bars over anyone (the victory picture). */
  unlabel(): void {
    for (const mesh of this.meshes.values()) mesh.unlabelled = true;
  }

  /** Hides fallen snails' shells the test picks out, so none passes for a winner's. */
  clearShells(inside: (at: { x: number; z: number }) => boolean, keep: readonly string[]): void {
    for (const [id, mesh] of this.meshes) {
      if (!keep.includes(id) && !mesh.alive && inside(mesh.group.position)) {
        mesh.group.visible = false;
      }
    }
  }

  /**
   * Creates, updates and removes meshes so they match `views`; `dt` (seconds, default 0) advances
   * the body animation and expressions.
   */
  sync(views: readonly SnailView[], dt = 0): void {
    const seen = new Set<string>();
    for (const v of views) {
      seen.add(v.id);
      let mesh = this.meshes.get(v.id);
      if (!mesh) {
        mesh = new SnailMesh(
          v.colour,
          this.assets,
          this.labelFactory,
          hashShellSeed(v.teamId, v.id),
          v.teamIndex,
        );
        mesh.setCastShadow(this.shadows);
        mesh.waterLevel = this.waterLevel;
        mesh.onDied = (at) => {
          this.debris.spawnPuff(at);
          this.lastDied.set(v.teamId, { x: at.x, y: at.y, z: at.z });
        };
        this.meshes.set(v.id, mesh);
        this.group.add(mesh.group);
      }
      mesh.hatOverride = this.hatLookup?.(v.id) ?? null;
      mesh.calm = this.calm;
      mesh.threats = this.threats;
      mesh.surface = this.surface;
      const g = this.terrain;
      const normal =
        g && v.alive && v.grounded !== false
          ? groundNormalAt((p) => g.normal(p), v.position)
          : null;
      mesh.groundNormal = normal;
      const shown = { ...v, position: this.seated(v, normal, dt) };
      mesh.apply(shown);
      mesh.animate(dt, shown);
      this.updateDebris(v, mesh, dt);
      this.faceCamera(mesh);
      mesh.billboard = () => this.renderBillboard(mesh);
    }
    for (const [id, mesh] of this.meshes) {
      if (seen.has(id)) continue;
      mesh.dispose();
      this.meshes.delete(id);
      this.ratios.delete(id);
      this.offsets.delete(id);
      this.steps.forget(id);
      this.maxHealths.delete(id);
      this.debris.forget(id);
    }
    this.debris.advance(dt);
    // Not while its player looks out of it: aiming needs a clear picture, not climbing advice.
    const steered = views.find((v) => v.isActive && v.alive && !v.bare);
    this.steep.update(dt, steered, this.quiet || this.threats.length > 0);
    this.syncFlowers(views);
    this.declutterDirty = true;
    this.declutter();
  }

  /** Eases a snail's drawn position onto the spot where its ball touches the slope. */
  private seated(
    v: SnailView,
    normal: { x: number; y: number; z: number } | null,
    dt: number,
  ): SnailView['position'] {
    const want = normal ? footPosition(v.position, normal) : v.position;
    const last = this.offsets.get(v.id) ?? { x: 0, y: 0, z: 0 };
    const k = dt > 0 ? 1 - Math.exp(-12 * dt) : 1;
    const max = dt > 0 ? MAX_SEAT_SPEED * dt : Infinity;
    for (const axis of ['x', 'y', 'z'] as const) {
      const step = (want[axis] - v.position[axis] - last[axis]) * k;
      last[axis] += Math.min(max, Math.max(-max, step));
    }
    this.offsets.set(v.id, last);
    const lag = this.steps.lag(v.id, v.position, v.grounded !== false && v.alive, dt);
    return {
      x: v.position.x + last.x + lag.x,
      y: v.position.y + last.y + lag.y,
      z: v.position.z + last.z + lag.z,
    };
  }

  /**
   * Feeds sim events to the snails' cosmetic reactions: hit squint and squash, wide eyes when
   * firing, stalks pulled in near explosions, cheering winners, landing squash.
   */
  handleEvents(events: readonly SimEvent[]): void {
    for (const e of events) {
      if (e.type === 'snailLanded') {
        this.meshes.get(e.snailId)?.animator.landed(Math.min(1, e.impactSpeed / 10));
        continue;
      }
      if (e.type === 'climbBlocked') {
        this.refuse(e.snailId);
        continue;
      }
      if (e.type === 'snailDrowned') this.meshes.get(e.snailId)?.markDrowned();
      if (e.type === 'snailDamaged') this.shedOnHit(e.snailId, e.amount);
      for (const r of [...reactionsForEvent(e), ...this.shots.feed(e)]) this.react(r);
    }
  }

  /** "Can't go that way": a little puff at the snail's nose and a wobble. */
  private refuse(id: string): void {
    const mesh = this.meshes.get(id);
    if (!mesh) return;
    const at = mesh.group.position.clone();
    for (const lift of [0.5, 0.9]) this.debris.spawnPuff(at.clone().setY(at.y + lift));
    mesh.animator.landed(0.45);
  }

  /** Applies one reaction to the snail, team or neighbourhood it targets. */
  private react(r: Reaction): void {
    if (r.snailId) this.meshes.get(r.snailId)?.react(r.kind, r.strength);
    for (const mesh of this.meshes.values()) {
      if (r.teamId !== undefined && mesh.teamId === r.teamId) mesh.react(r.kind, r.strength);
      if (!r.near) continue;
      const p = mesh.group.position;
      const d = Math.hypot(p.x - r.near.x, p.y + 0.4 - r.near.y, p.z - r.near.z);
      const k = scareStrength(d, r.near.radius);
      if (k > 0.05) mesh.react(r.kind, k);
    }
  }

  /** Spawns crossing fragments and critical smoke for one snail view. */
  private updateDebris(v: SnailView, mesh: SnailMesh, dt: number): void {
    const ratio = v.maxHealth > 0 ? v.health / v.maxHealth : 1;
    const prev = this.ratios.get(v.id) ?? ratio;
    this.ratios.set(v.id, ratio);
    this.maxHealths.set(v.id, v.maxHealth);
    const n = crossingFragmentCount(prev, ratio);
    if (n > 0) this.debris.spawnFragments(mesh.group.position, v.colour, n);
    if (v.alive && crackStateFor(ratio) === 'critical') {
      this.debris.tickSmoke(v.id, mesh.group.position, dt);
    }
  }

  /** Sheds a few fragments from a hit snail's shell. */
  private shedOnHit(id: string, amount: number): void {
    const mesh = this.meshes.get(id);
    if (!mesh) return;
    const n = hitFragmentCount(amount, this.maxHealths.get(id) ?? 0);
    this.debris.spawnFragments(mesh.group.position, mesh.colour, n);
  }

  private declutterDirty = true;
  private camKey = '';

  /**
   * Render-time hook: the camera has its final pose here (it moves after `update`), so the first
   * bar of a frame re-faces every label and re-runs the declutter when the camera or snails changed.
   */
  private renderBillboard(mesh: SnailMesh): void {
    const cam = this.camera;
    if (cam) {
      cam.updateMatrixWorld(true);
      const e = cam.matrixWorld.elements;
      const key = `${e[12]!.toFixed(3)},${e[13]!.toFixed(3)},${e[14]!.toFixed(3)},${e[0]!.toFixed(4)},${e[2]!.toFixed(4)},${e[5]!.toFixed(4)}`;
      if (this.declutterDirty || key !== this.camKey) {
        this.camKey = key;
        this.declutterDirty = false;
        for (const m of this.meshes.values()) this.faceCamera(m);
        this.declutter();
      }
    }
    this.faceCamera(mesh);
  }

  /** Orients the bar towards the camera and sizes labels for its current distance. */
  private faceCamera(mesh: SnailMesh): void {
    const cam = this.camera;
    if (!cam) return;
    mesh.barGroup.quaternion.copy(cam.quaternion);
    const d = cam.position.distanceTo(mesh.group.position);
    const scale = labelScaleForDistance(d);
    mesh.setLabelScale(scale);
    if (cam instanceof THREE.PerspectiveCamera) {
      const height = typeof window === 'undefined' ? 1080 : window.innerHeight;
      const px = (scale * NUMBER_HEIGHT * height) / (2 * d * Math.tan((cam.fov * Math.PI) / 360));
      mesh.setNumberShown(px >= NUMBER_MIN_PX);
    }
  }

  /**
   * Keeps each snail's label stack (health bar plus name tag) clear of its neighbours: nearer
   * snails win, the others are lifted by whole stack heights, and a name tag with no free slot is
   * hidden. The bar itself is never hidden. Lifts live on the mesh so the per-frame re-billboard
   * keeps them.
   */
  private declutter(): void {
    const cam = this.camera;
    if (!(cam instanceof THREE.PerspectiveCamera)) return;
    cam.updateMatrixWorld();
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2);
    const tmp = new THREE.Vector3();
    const entries: { id: string; mesh: SnailMesh; box: LabelBox; compact: LabelBox }[] = [];
    for (const [id, mesh] of this.meshes) {
      mesh.setLabelLift(0);
      if (!mesh.barGroup.visible) continue;
      tmp.copy(mesh.group.position).y += mesh.barGroup.position.y;
      const d = cam.position.distanceTo(tmp);
      const ndc = tmp.project(cam);
      const unit = 1 / (d * tanHalf); // world metres -> NDC height
      const make = (e: LabelExtent): LabelBox => ({
        id,
        x: ndc.x + (e.cx * unit) / cam.aspect,
        y: ndc.y + e.cy * unit,
        width: (e.w * unit) / cam.aspect,
        height: e.h * unit,
        distance: d,
        priority: mesh.nameTag.visible ? 1 : 0,
      });
      const f = mesh.labelScale;
      const compact = make(labelExtent(f, false));
      entries.push({
        id,
        mesh,
        compact,
        box: mesh.nameTag.visible ? make(labelExtent(f, true)) : compact,
      });
    }
    // A name plate with no free slot falls back to a bar-only box (plate hidden) and we re-pack.
    const dropped = new Set<string>();
    let placements = declutterLabels(entries.map((e) => (dropped.has(e.id) ? e.compact : e.box)));
    for (let pass = 0; pass < entries.length; pass++) {
      const bad = placements.filter(
        (p) =>
          p.hidden &&
          !dropped.has(p.id) &&
          entries.find((e) => e.id === p.id)!.mesh.nameTag.visible,
      );
      if (bad.length === 0) break;
      for (const p of bad) dropped.add(p.id);
      placements = declutterLabels(entries.map((e) => (dropped.has(e.id) ? e.compact : e.box)));
    }
    for (const p of placements) {
      const e = entries.find((x) => x.id === p.id)!;
      if (dropped.has(p.id)) e.mesh.nameTag.visible = false;
      const box = dropped.has(p.id) ? e.compact : e.box;
      // Hidden bars (no slot at all) take the largest lift rather than vanishing.
      e.mesh.setLabelLift(p.hidden ? 0 : p.offsetY * box.distance * tanHalf);
    }
  }

  /** Removes all meshes and frees every geometry, material and texture. */
  dispose(): void {
    for (const mesh of this.meshes.values()) mesh.dispose();
    this.meshes.clear();
    this.debris.dispose();
    this.flowerAssets.dispose();
    this.assets.dispose();
    this.group.removeFromParent();
  }
}
