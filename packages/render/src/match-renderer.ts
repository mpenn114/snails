import * as THREE from 'three';
import { SdfGrid } from '@snails/core';
import type { GameSnapshot, SimEvent, TerrainStyle } from '@snails/core';
import { createPrewarm, type Prewarm } from './prewarm.js';
import { createCinema, type Cinema, type CinemaOptions } from './camera/cinema.js';
import type { CameraMode, CameraRig, CameraRigOptions } from './camera/camera-rig.js';
import { collectOccluders } from './camera/occluders.js';
import { createMatchRig, wantsStillCamera } from './camera/rig-setup.js';
import type { Point3 } from './camera/camera-pose.js';
import type { ExplosionEffects } from './effects/explosion-effects.js';
import { TechUnlockBurst } from './effects/tech-unlock-burst.js';
import { ResearchVisuals, type TeamResearchInput } from './research/research-visuals.js';
import type { TechVisualLookup } from './research/shell-look.js';
import type { SplashEffects } from './effects/splash-effects.js';
import { moodForSeed, moodSeedFromGrid, type MoodName } from './environment/mood.js';
import type { WindParticles } from './environment/wind-particles.js';
import {
  cloneGrid,
  makeExplosions,
  makeProjectiles,
  makeProps,
  scorchBlasts,
  makeSplashes,
  makeStrands,
  makeWind,
} from './match-factories.js';
import type { ScheduledLayer } from './effects/scheduled-layer.js';
import type { AreaLayer } from './effects/area-layer.js';
import type { ObjectLayer } from './effects/object-layer.js';
import type { HillLayer } from './effects/hill-layer.js';
import type { StrandEffects } from './effects/strand-effects.js';
import type { CrateLayer } from './effects/crate-layer.js';
import type { ProjectileLayer } from './effects/projectile-layer.js';
import { makeItemLayers } from './effects/item-layers.js';
import { SnapshotBuffer } from './interpolation.js';
import { createGltfModelLoader, type ModelLoader } from './props/model-loader.js';
import type { PropLayer } from './props/prop-layer.js';
import type { QualityTier } from './quality.js';
import type { FrameUpdater, RenderState } from './render-loop.js';
import type { LabelTextureFactory } from './snail-assets.js';
import { SnailLayer } from './snail-layer.js';
import { snailViewsFromSnapshot } from './snail-view.js';
import { createWorkerPool, type MeshTransport } from './terrain/mesh-transport.js';
import { createMatchTerrainMaterial, type TerrainMaterial } from './terrain/terrain-material.js';
import type { TerrainTextureSources } from './terrain/terrain-textures.js';
import { TerrainMeshManager } from './terrain/terrain-mesh-manager.js';
import { TerrainReplica } from './terrain/terrain-replica.js';
import type { GameView } from './view.js';

/** Data needed to start rendering a match. */
export interface MatchInit {
  /**
   * Terrain voxel grid at match start. The renderer keeps its own copy (the caller's grid is
   * never mutated). Producing it (e.g. generating from a seed) is the caller's job: core's
   * generator is forbidden to render by the boundary rule.
   */
  grid: SdfGrid;
  /** Water surface height in metres. */
  waterLevel: number;
  /** Time-of-day look; by default derived from the start terrain (so from the match seed). */
  mood?: MoodName;
  /** Map style, used only to theme the terrain colours and scenery. */
  mapStyle?: TerrainStyle;
}

/** Terrain world bounds and water level handed to the view factory. */
export interface ViewEnvironment {
  bounds: { min: THREE.Vector3; max: THREE.Vector3 };
  waterLevel: number;
}

/** Everything {@link MatchRenderer} needs injected. */
export interface MatchRendererDeps {
  /** Builds the view once the terrain bounds and water level are known. */
  makeView: (env: ViewEnvironment) => GameView;
  /** Mesh transport factory; default is a 2-worker pool (browser only). */
  makeTransport?: () => MeshTransport;
  /** Clock in ms for snapshot interpolation. */
  now: () => number;
  /** Random source for effects (tests inject a seeded one). */
  random?: () => number;
  /** Name-tag texture factory for snail labels (inject in Node). */
  labelFactory?: LabelTextureFactory;
  /**
   * URL prefix (ending in `/`) the scenery models are served from, e.g. `./models/`. Without it
   * no props are drawn (tests, headless use).
   */
  modelBaseUrl?: string;
  /** Model loader override (tests inject a fake; default fetches glTF with GLTFLoader). */
  modelLoader?: ModelLoader;
  /** Terrain texture URLs (loaded async; the palette colours show until they arrive). */
  terrainTextures?: TerrainTextureSources;
  /** Camera rig overrides (the phone uses a three-quarter follow yaw offset). */
  rigOptions?: Partial<CameraRigOptions>;
  /** Broadcast extras (replay, slow motion); the TV display turns them on. */
  cinema?: CinemaOptions;
}

/** An extra per-frame layer plugged in via {@link MatchRenderer.addLayer}. */
export interface ExtraLayer {
  /** Debug name. */
  name: string;
  /** Object added to the effects root. */
  group?: THREE.Object3D;
  /** Per-frame updater. */
  updater?: FrameUpdater;
}

/** Layers and managers that exist only between `init` and teardown. */
interface Built {
  view: GameView;
  terrain: TerrainMeshManager;
  replica: TerrainReplica;
  snails: SnailLayer;
  projectiles: ProjectileLayer;
  areas: AreaLayer;
  objects: ObjectLayer;
  hill: HillLayer;
  strands: StrandEffects;
  scheduled: ScheduledLayer;
  crates: CrateLayer;
  props: PropLayer | null;
  explosions: ExplosionEffects;
  splashes: SplashEffects;
  unlock: TechUnlockBurst;
  rig: CameraRig;
  wind: WindParticles;
  cinema: Cinema;
  material: TerrainMaterial;
  prewarm: Prewarm;
  removers: (() => void)[];
}

/**
 * Facade composing view, terrain, snails, projectiles, explosions and camera into one object
 * driven purely by data: `init`, `pushSnapshot` and `handleEvents`.
 */
export class MatchRenderer {
  private built: Built | null = null;
  private size: { w: number; h: number } | null = null;
  private tier: QualityTier | null = null;
  private readonly buffer: SnapshotBuffer;
  private readonly extras: ExtraLayer[] = [];
  private ownedLoader: ModelLoader | null = null;
  private readonly research = new ResearchVisuals();

  /** Creates an idle renderer; nothing is built until `init`. */
  constructor(private readonly deps: MatchRendererDeps) {
    this.buffer = new SnapshotBuffer({
      now: deps.now,
      lagMs: () => (this.built?.cinema.warp.lag ?? 0) * 1000,
    });
  }

  /** The game view (null before `init`). */
  get view(): GameView | null {
    return this.built?.view ?? null;
  }
  /** Snail layer (null before `init`). */
  get snailLayer(): SnailLayer | null {
    return this.built?.snails ?? null;
  }
  /** Projectile layer (null before `init`). */
  get projectileLayer(): ProjectileLayer | null {
    return this.built?.projectiles ?? null;
  }
  /** Explosion effects (null before `init`). */
  get explosionEffects(): ExplosionEffects | null {
    return this.built?.explosions ?? null;
  }
  /** Scenery props (null before `init`, or when no `modelBaseUrl` was given). */
  get propLayer(): PropLayer | null {
    return this.built?.props ?? null;
  }
  /** Terrain mesh manager (null before `init`). */
  get terrainMeshes(): TerrainMeshManager | null {
    return this.built?.terrain ?? null;
  }
  /** Terrain replica (null before `init`). */
  get terrainReplica(): TerrainReplica | null {
    return this.built?.replica ?? null;
  }
  /** Resolves true once terrain textures loaded (false if none or failed); null before `init`. */
  get terrainTexturesReady(): Promise<boolean> | null {
    return this.built?.material.texturesReady ?? null;
  }
  /** Resolves once shaders are compiled and frames are being drawn (null before `init`). */
  get prewarmed(): Promise<void> | null {
    return this.built?.prewarm.ready ?? null;
  }
  /** Camera rig, follow mode by default (null before `init`). */
  get cameraRig(): CameraRig | null {
    return this.built?.rig ?? null;
  }

  /** Builds the view and all layers for a new match; disposes any previous one. */
  init(init: MatchInit): void {
    this.teardown();
    const ws = init.grid.worldSize();
    const bounds = { min: new THREE.Vector3(0, 0, 0), max: new THREE.Vector3(ws.x, ws.y, ws.z) };
    const view = this.deps.makeView({ bounds, waterLevel: init.waterLevel });
    view.setMood(init.mood ?? moodForSeed(moodSeedFromGrid(init.grid)));
    if (this.tier) view.setTier(this.tier);
    if (this.size) view.resize(this.size.w, this.size.h);
    this.built = this.build(view, init);
    view.setSource(this.buffer);
  }

  private build(view: GameView, init: MatchInit): Built {
    const { grid: source, waterLevel, mapStyle = 'island' } = init;
    const q = view.quality;
    const grid = cloneGrid(source);
    const { material, terrain } = this.makeTerrain(view, grid, { source, waterLevel, mapStyle });
    const snails = this.makeSnails(view, grid);
    snails.setWaterLevel(waterLevel);
    const projectiles = makeProjectiles(q);
    const items = makeItemLayers();
    const { areas, scheduled, crates, objects, hill } = items;
    const strands = makeStrands(q.particleScale, this.deps.random);
    const explosions = makeExplosions(q, grid, mapStyle, this.deps.random);
    const loader = () => this.deps.modelLoader ?? (this.ownedLoader ??= createGltfModelLoader());
    const props = makeProps(grid, waterLevel, q, mapStyle, this.deps.modelBaseUrl, loader);
    view.roots.entities.add(snails.group, snails.debrisGroup, ...(props ? [props.group] : []));
    const splashes = makeSplashes(view, source, waterLevel, this.deps.random);
    const wind = makeWind(grid, q.particleScale, this.deps.random);
    const unlock = this.makeUnlock(view, snails);
    const effects = [projectiles, areas, scheduled, explosions, splashes, strands, crates].map(
      (l) => l.group,
    );
    view.roots.effects.add(...effects, objects.group, hill.group, wind.object);
    const occluders = () => collectOccluders(view.roots.entities);
    const rig = createMatchRig(view.camera, grid, { occluders, ...this.deps.rigOptions });
    const cinema = createCinema(
      { view, rig, grid, terrain, material, live: this.buffer },
      [explosions, snails, objects],
      this.deps.cinema,
      wantsStillCamera(this.deps.rigOptions),
    );
    const built: Built = {
      view,
      terrain,
      replica: new TerrainReplica({ grid }),
      snails,
      projectiles,
      ...items,
      strands,
      props,
      explosions,
      splashes,
      unlock,
      rig,
      wind,
      cinema,
      material,
      prewarm: createPrewarm(view, () => terrain.idle && (props?.settled ?? true)),
      removers: [],
    };
    this.registerUpdaters(built);
    return built;
  }

  private makeTerrain(
    view: GameView,
    grid: SdfGrid,
    look: { source: SdfGrid; waterLevel: number; mapStyle: TerrainStyle },
  ): { material: TerrainMaterial; terrain: TerrainMeshManager } {
    const q = view.quality;
    const transport = this.deps.makeTransport?.() ?? createWorkerPool(2);
    const material = createMatchTerrainMaterial(
      view.tier,
      { grid: look.source, waterLevel: look.waterLevel, mapStyle: look.mapStyle },
      this.deps.terrainTextures,
    );
    const terrain = new TerrainMeshManager({
      ...{ grid, transport, material },
      budgetMs: q.chunkBudgetMs,
      lodDistance: q.terrainLodDistance,
      shadows: q.shadows,
      ambientOcclusion: q.terrainDetail ? 'full' : 'cheap',
    });
    terrain.markAllDirty();
    view.roots.terrain.add(terrain.group);
    return { material, terrain };
  }

  private makeUnlock(view: GameView, snails: SnailLayer): TechUnlockBurst {
    const unlock = new TechUnlockBurst(
      (id) => snails.livingPositions(id),
      view.quality.particleScale,
      this.deps.random,
    );
    view.roots.effects.add(unlock.group);
    return unlock;
  }

  private makeSnails(view: GameView, grid: SdfGrid): SnailLayer {
    const layer = new SnailLayer({
      camera: view.camera,
      tier: view.tier,
      shadows: view.quality.shadows,
      research: this.research,
      selectViews: (s: RenderState) => snailViewsFromSnapshot(s.snapshot),
      ...(this.deps.labelFactory ? { labelFactory: this.deps.labelFactory } : {}),
    });
    layer.setTerrain(grid);
    return layer;
  }

  private registerUpdaters(b: Built): void {
    const add = (fn: FrameUpdater): void => {
      b.removers.push(b.view.addUpdater(fn));
    };
    b.view.loop.setTimeScale((dt) => b.cinema.warp.advance(dt));
    add((dt, s, real = dt) => {
      b.cinema.update(real);
      // The director sees the replayed state once a replay has swapped the source.
      b.rig.update(real, s);
    });
    add(() => {
      const t = b.rig.pose().target;
      b.terrain.setFocus(new THREE.Vector3(t.x, t.y, t.z));
      b.terrain.update();
    });
    add(b.snails.updater);
    if (b.props) add(b.props.updater);
    add(b.projectiles.updater);
    add(b.areas.updater);
    add(b.objects.updater);
    add(b.hill.updater);
    add(b.strands.updater);
    add(b.scheduled.updater);
    add(b.crates.updater);
    add(b.explosions.updater);
    add(b.unlock.updater);
    add((_dt, s) => {
      if (s) b.view.water?.setLevel(s.snapshot.terrain.waterLevel);
    });
    add(b.splashes.updater);
    add((dt) => b.material.scorch.advance(dt));
    add(b.wind.updater);
    add(b.prewarm.updater);
    for (const e of this.extras) this.attachExtra(b, e);
  }

  private attachExtra(b: Built, e: ExtraLayer): void {
    if (e.updater) b.removers.push(b.view.addUpdater(e.updater));
    if (e.group) b.view.roots.effects.add(e.group);
  }

  /** Feeds a server snapshot into the interpolation buffer; false if it was dropped. */
  pushSnapshot(snapshot: GameSnapshot): boolean {
    const added = this.buffer.push(snapshot);
    if (added) this.built?.cinema.snapshot(snapshot);
    return added;
  }

  /** Sets where tech `visual` payloads come from (the content registry's technologies). */
  setTechVisuals(lookup: TechVisualLookup): void {
    this.research.setLookup(lookup);
  }

  /**
   * Feeds the snapshot's public per-team research entries (shimmer flag, researched ids). Safe to
   * call on every snapshot; absolute, so a late joiner shows the right shells without replay.
   */
  setResearchTeams(teams: readonly TeamResearchInput[] | undefined): void {
    this.research.setTeams(teams);
  }

  /** Applies a catch-up terrain history silently (no effects); the mesh rebuilds in one budgeted pass. */
  applyTerrainHistory(events: readonly SimEvent[]): void {
    this.built?.replica.applyHistory(events);
  }

  /** Fans events out to the terrain replica and explosion effects. */
  handleEvents(events: readonly SimEvent[]): void {
    // Before the carve: ends a replay the match has moved past and remembers the ground.
    this.built?.cinema.before(events);
    const live = this.buffer.getState()?.snapshot ?? null;
    this.built?.rig.director?.events(events, live);
    this.built?.replica.applyEvents(events);
    this.built?.explosions.handleEvents(events);
    this.built?.strands.handleEvents(events);
    this.built?.crates.handleEvents(events);
    this.built?.objects.handleEvents(events);
    this.built?.snails.handleEvents(events);
    this.built?.unlock.handleEvents(events);
    this.shakeCamera(events);
    if (!this.built) return;
    scorchBlasts(this.built.material.scorch, events);
    this.built.cinema.after(events);
  }

  /** Shows the likely flight path of the current aim to the camera director (null clears it). */
  setAimPath(path: readonly Point3[] | null): void {
    this.built?.rig.director?.setAim(path);
  }

  /** Cuts to the heroic victory shot of these snails. */
  celebrate(snailIds: readonly string[]): void {
    this.built?.cinema.stop();
    this.built?.rig.setMode('follow');
    this.built?.rig.director?.celebrate(snailIds);
  }

  /** Fraction of the frame height covered at the bottom (a weapon bar); shots sit above it. */
  setBottomInset(fraction: number): void {
    if (this.built) this.built.rig.bottomInset = fraction;
  }

  /** Ends an instant replay early. */
  skipReplay(): boolean {
    const replaying = this.built?.cinema.replaying ?? false;
    this.built?.cinema.stop();
    return replaying;
  }

  /** Applies the reduced-motion choice to shake, hit-stop, punch and slow motion. */
  setReducedMotion(reduced: boolean): void {
    this.built?.rig.shake.setScale(reduced ? 0 : 1);
    this.built?.cinema.setReducedMotion(reduced);
    this.built?.rig.director?.setReducedMotion(reduced);
  }

  /** Adds camera shake for each explosion, scaled by blast size and distance from the camera. */
  private shakeCamera(events: readonly SimEvent[]): void {
    const b = this.built;
    if (!b) return;
    const c = b.view.camera.position;
    for (const e of events) {
      if (e.type !== 'explosion') continue;
      const p = e.position;
      b.rig.shake.addBlast(e.radius, p.x, p.y, p.z, c.x, c.y, c.z);
    }
  }

  /**
   * Hook for extra layers such as wind particles: `group` joins the effects root and `updater`
   * runs every frame. Works before or after `init` (re-attached on re-init). Returns a remover.
   */
  addLayer(layer: ExtraLayer): () => void {
    this.extras.push(layer);
    if (this.built) this.attachExtra(this.built, layer);
    return () => {
      const i = this.extras.indexOf(layer);
      if (i >= 0) this.extras.splice(i, 1);
      layer.group?.removeFromParent();
    };
  }

  /** Switches camera mode (follow by default). */
  setCameraMode(mode: CameraMode): void {
    this.built?.rig.setMode(mode);
  }

  /** Sets the quality tier; applied immediately if initialised, else on `init`. */
  setTier(tier: QualityTier): void {
    this.tier = tier;
    const b = this.built;
    if (!b) return;
    b.view.setTier(tier);
    b.terrain.setShadows(b.view.quality.shadows);
    b.snails.setShadows(b.view.quality.shadows);
    b.props?.setShadows(b.view.quality.shadows);
  }

  /** Resizes the view; remembered until `init`. */
  resize(width: number, height: number): void {
    this.size = { w: width, h: height };
    this.built?.view.resize(width, height);
  }

  private teardown(): void {
    const b = this.built;
    this.built = null;
    this.buffer.reset();
    if (!b) return;
    for (const r of b.removers) r();
    b.prewarm.dispose();
    b.terrain.dispose();
    b.snails.dispose();
    b.props?.dispose();
    b.projectiles.dispose();
    b.areas.dispose();
    b.objects.dispose();
    b.hill.dispose();
    b.strands.dispose();
    b.scheduled.dispose();
    b.crates.dispose();
    b.explosions.dispose();
    b.splashes.dispose();
    b.unlock.dispose();
    b.wind.dispose();
    b.material.dispose();
    b.view.dispose();
  }

  /** Disposes everything. */
  dispose(): void {
    this.teardown();
    this.ownedLoader?.dispose();
    this.ownedLoader = null;
  }
}
