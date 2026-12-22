import * as THREE from 'three';
import type { Projectile } from '@snails/core';
import type { FrameUpdater, RenderState } from '../render-loop.js';
import { createToonMaterial } from '../style/materials.js';
import { PALETTE } from '../style/palette.js';
import { wispAlpha, wispScale } from './blast-params.js';
import type { ChunkPhysics } from './chunk-pool.js';
import { RibbonTrail } from './ribbon-trail.js';
import { SoftPuffs } from './soft-puffs.js';
import { createSoftSpriteTexture } from './soft-sprite.js';
import {
  LOOK_SCALE,
  LOOK_SPIN,
  LOOK_TRAIL,
  buildLookGeometry,
  lookFor,
  type ProjectileLook,
} from './projectile-looks.js';
import { DEFAULT_VFX, vfxFor } from './weapon-vfx.js';
import { createTrailState, emitTrail, type TrailSpec, type TrailState } from './trail-emitter.js';

/** Options for {@link ProjectileLayer}. */
export interface ProjectileLayerOptions {
  /** Trail puffs kept alive per projectile at quality 1 (min 4, default 48). */
  trailLength?: number;
  /** Tier particle multiplier (`particleScale`); thins the trail on weak devices. Default 1. */
  quality?: number;
  /** Multiplier on the projectile's own radius for the pebble (default 1). */
  radiusScale?: number;
  /** Maps render state to projectiles (default: snapshot projectiles). */
  selectProjectiles?: (state: RenderState) => readonly Projectile[];
  /** Pebbles cast shadows (default false). */
  shadows?: boolean;
  /** Most shell point lights (tier `maxDynamicLights`; 0 = none). Default 1, never above 2. */
  maxLights?: number;
}

/** Seconds one trail puff lives. */
const PUFF_LIFE = 0.9;
/** Simultaneous projectiles the trail pool is sized for. */
const POOL_PROJECTILES = 3;
/** Halo sprite radius as a multiple of the shell radius. */
const HALO_SCALE = 3.4;
/** Back-face outline scale: the dark rim that keeps the shell readable on any backdrop. */
const OUTLINE_SCALE = 1.16;
/** Shell light intensity (candela-ish; small, it only warms the ground a little). */
const SHELL_LIGHT = 4;
const PUFF_PHYSICS: ChunkPhysics = { gravity: -0.25, drag: 1.2, restitution: 0 };

const FORWARD = new THREE.Vector3(0, 0, 1);
const tmpDir = new THREE.Vector3();
const tmpSpin = new THREE.Quaternion();

const LOOKS = Object.keys(LOOK_SCALE) as ProjectileLook[];

/** One in-flight projectile: a spinning pebble, stone or drill bit plus its trail emission state. */
export class ProjectileMesh {
  /** Root group. */
  readonly group = new THREE.Group();
  /** The pebble mesh. */
  readonly pebble: THREE.Mesh;
  /** Dark back-face outline following the pebble. */
  readonly outline: THREE.Mesh;
  /** Warm additive halo around the pebble. */
  readonly halo: THREE.Sprite;
  /** Where the trail last emitted from. */
  readonly trail: TrailState = createTrailState();
  /** The glowing streak behind the shell (set by the layer). */
  ribbon: RibbonTrail | null = null;

  /** Creates a mesh sharing the given geometry and material. */
  constructor(
    pebbleGeo: THREE.BufferGeometry,
    pebbleMat: THREE.Material,
    readonly look: ProjectileLook = 'pebble',
    outlineMat?: THREE.Material,
    haloMat?: THREE.SpriteMaterial,
  ) {
    this.pebble = new THREE.Mesh(pebbleGeo, pebbleMat);
    this.outline = new THREE.Mesh(pebbleGeo, outlineMat ?? pebbleMat);
    this.outline.visible = outlineMat !== undefined;
    this.halo = new THREE.Sprite(haloMat ?? new THREE.SpriteMaterial());
    this.halo.visible = haloMat !== undefined;
    this.group.add(this.outline, this.pebble, this.halo);
  }

  /** Moves the pebble, aims it along its velocity and spins it about that axis by age. */
  apply(p: Projectile, radiusScale: number): void {
    const r = Math.max(0.05, p.radius) * radiusScale * LOOK_SCALE[this.look];
    this.pebble.position.set(p.position.x, p.position.y, p.position.z);
    this.pebble.scale.set(r, r, r);
    tmpDir.set(p.velocity.x, p.velocity.y, p.velocity.z);
    if (tmpDir.lengthSq() > 1e-8) {
      this.pebble.quaternion.setFromUnitVectors(FORWARD, tmpDir.normalize());
    }
    tmpSpin.setFromAxisAngle(FORWARD, p.age * LOOK_SPIN[this.look]);
    this.pebble.quaternion.multiply(tmpSpin);
    this.outline.position.copy(this.pebble.position);
    this.outline.quaternion.copy(this.pebble.quaternion);
    this.outline.scale.setScalar(r * OUTLINE_SCALE);
    this.halo.position.copy(this.pebble.position);
    this.halo.scale.setScalar(r * HALO_SCALE);
  }

  /** Detaches from the parent. */
  dispose(): void {
    this.group.removeFromParent();
  }
}

/** Owns pebble meshes and a shared instanced puff trail for in-flight projectiles. */
export class ProjectileLayer {
  /** Attach this to `roots.effects`. */
  readonly group = new THREE.Group();
  /** Loop-compatible updater: syncs from the render state and ages the trail each frame. */
  readonly updater: FrameUpdater;
  private readonly meshes = new Map<string, ProjectileMesh>();
  private readonly geos = new Map<ProjectileLook, THREE.BufferGeometry>(
    LOOKS.map((l) => [l, buildLookGeometry(l)]),
  );
  /** Slightly emissive core so the shell stays readable against dark terrain and feeds the bloom. */
  private readonly pebbleMat = Object.assign(
    createToonMaterial({ color: 0xffffff, flat: true, vertexColors: true }),
    { emissive: new THREE.Color(PALETTE.uiAccent).multiplyScalar(0.22) },
  );
  private readonly outlineMat = new THREE.MeshBasicMaterial({
    color: PALETTE.uiInk,
    side: THREE.BackSide,
  });
  private readonly haloTex = createSoftSpriteTexture(32);
  private readonly haloMats = new Map<number, THREE.SpriteMaterial>();
  private readonly puffs: SoftPuffs;
  /** Ribbons still fading after their shell has gone. */
  private readonly fading = new Set<RibbonTrail>();
  private readonly lights: THREE.PointLight[] = [];
  private readonly radiusScale: number;
  private readonly shadows: boolean;
  private readonly spacing: number;

  /** Creates an empty layer. */
  constructor(opts: ProjectileLayerOptions = {}) {
    const q = Math.min(1, Math.max(0.1, opts.quality ?? 1));
    const perProjectile = Math.max(4, Math.floor((opts.trailLength ?? 64) * q));
    this.spacing = 0.12 / Math.sqrt(q);
    this.radiusScale = opts.radiusScale ?? 1;
    this.shadows = opts.shadows ?? false;
    this.group.name = 'projectiles';
    this.puffs = new SoftPuffs(perProjectile * POOL_PROJECTILES, PUFF_PHYSICS, {
      scale: wispScale,
      alpha: wispAlpha,
    });
    this.group.add(this.puffs.mesh);
    const nLights = Math.min(2, Math.max(0, Math.floor(opts.maxLights ?? 1)));
    for (let i = 0; i < nLights; i++) {
      const light = new THREE.PointLight(PALETTE.uiAccent, 0, 9, 2);
      this.lights.push(light);
      this.group.add(light);
    }
    const select =
      opts.selectProjectiles ?? ((s: RenderState): readonly Projectile[] => s.snapshot.projectiles);
    this.updater = (dt, state) => {
      if (state) this.sync(select(state), dt);
      else this.advanceTrails(dt);
    };
  }

  /** Number of live projectile meshes. */
  get size(): number {
    return this.meshes.size;
  }

  /** Number of live trail puffs. */
  get livePuffs(): number {
    return this.puffs.live;
  }

  /** Mesh for a projectile id, if present. */
  get(id: string): ProjectileMesh | undefined {
    return this.meshes.get(id);
  }

  /** Creates, updates and removes meshes to match `projectiles` by id, and ages the trail by `dt`. */
  sync(projectiles: readonly Projectile[], dt = 0): void {
    const seen = new Set<string>();
    let lit = 0;
    for (const p of projectiles) {
      seen.add(p.id);
      const mesh = this.meshes.get(p.id) ?? this.addMesh(p);
      mesh.apply(p, this.radiusScale);
      mesh.ribbon?.push(p.position.x, p.position.y, p.position.z);
      const prof = vfxFor(p.weaponId);
      const spec: TrailSpec = {
        spacing: this.spacing * prof.trail.spacing,
        size: this.shellRadius(p, mesh.look) * 0.5 * prof.trail.size,
        life: PUFF_LIFE,
        colour: prof.trail === DEFAULT_VFX.trail ? LOOK_TRAIL[mesh.look] : prof.trail.colour,
      };
      emitTrail(this.puffs.pool, mesh.trail, p.position.x, p.position.y, p.position.z, spec);
      if (lit < this.lights.length) this.lightShell(this.lights[lit++], p, prof.flashColour);
    }
    for (let i = lit; i < this.lights.length; i++)
      (this.lights[i] as THREE.PointLight).intensity = 0;
    for (const [id, mesh] of this.meshes) {
      if (seen.has(id)) continue;
      if (mesh.ribbon) this.fading.add(mesh.ribbon);
      mesh.dispose();
      this.meshes.delete(id);
    }
    this.advanceTrails(dt);
  }

  private shellRadius(p: Projectile, look: ProjectileLook): number {
    return Math.max(0.05, p.radius) * this.radiusScale * LOOK_SCALE[look];
  }

  private haloFor(colour: number): THREE.SpriteMaterial {
    let mat = this.haloMats.get(colour);
    if (!mat) {
      mat = new THREE.SpriteMaterial({
        map: this.haloTex,
        color: colour,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      this.haloMats.set(colour, mat);
    }
    return mat;
  }

  private addMesh(p: Projectile): ProjectileMesh {
    const look = lookFor(p.weaponId);
    const prof = vfxFor(p.weaponId);
    const glow = prof === DEFAULT_VFX ? PALETTE.uiAccent : prof.flashColour;
    const mesh = new ProjectileMesh(
      this.geos.get(look) as THREE.BufferGeometry,
      this.pebbleMat,
      look,
      this.outlineMat,
      this.haloFor(glow),
    );
    mesh.pebble.castShadow = this.shadows;
    mesh.ribbon = new RibbonTrail(glow, this.shellRadius(p, look) * 0.75);
    this.meshes.set(p.id, mesh);
    this.group.add(mesh.group, mesh.ribbon.mesh);
    return mesh;
  }

  private advanceTrails(dt: number): void {
    this.puffs.advance(dt);
    for (const m of this.meshes.values()) m.ribbon?.advance(dt);
    for (const r of this.fading) {
      r.advance(dt);
      if (!r.empty) continue;
      r.dispose();
      this.fading.delete(r);
    }
  }

  private lightShell(light: THREE.PointLight | undefined, p: Projectile, colour: number): void {
    if (!light) return;
    light.position.set(p.position.x, p.position.y, p.position.z);
    light.color.set(colour);
    light.intensity = SHELL_LIGHT * Math.max(0.5, Math.min(2, p.radius * 4));
  }

  /** Removes all meshes and frees shared geometry/materials. */
  dispose(): void {
    for (const mesh of this.meshes.values()) {
      mesh.ribbon?.dispose();
      mesh.dispose();
    }
    for (const r of this.fading) r.dispose();
    this.fading.clear();
    this.meshes.clear();
    this.puffs.dispose();
    for (const l of this.lights) l.removeFromParent();
    this.outlineMat.dispose();
    for (const m of this.haloMats.values()) m.dispose();
    this.haloTex.dispose();
    for (const geo of this.geos.values()) geo.dispose();
    this.pebbleMat.dispose();
    this.group.removeFromParent();
  }
}
