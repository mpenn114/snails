import * as THREE from 'three';
import type { ExplosionEvent, SimEvent } from '@snails/core';
import type { FrameUpdater } from '../render-loop.js';
import { PALETTE } from '../style/palette.js';
import { FLASH_LIFE } from './blast-params.js';
import type { Burst } from './burst-parts.js';
import { RECIPES, type GroundColours } from './burst-recipes.js';
import { CloudPuffs } from './cloud-puffs.js';
import { DebrisKit } from './debris-kit.js';
import { FlashBurst } from './flash-burst.js';
import { GroundWave, type GroundSampler } from './ground-wave.js';
import { SparkStreaks } from './spark-streaks.js';
import { vfxFor, type WeaponVfx } from './weapon-vfx.js';

/** Options for {@link ExplosionEffects}. */
export interface ExplosionEffectsOptions {
  /** Multiplier on element counts and pool sizes (tier `particleScale`; 0.25 on phones). Default 1. */
  quality?: number;
  /**
   * Max simultaneous flash lights (tier `maxDynamicLights`). 0 means no light at all (mobile);
   * the flash and shockwave still animate. Default 4.
   */
  maxLights?: number;
  /** Capacity of the spark pool at quality 1. Default 420. */
  poolCapacity?: number;
  /** Random source in [0,1); inject for tests and deterministic shots. Default Math.random. */
  random?: () => number;
  /** Terrain height lookup so dust, waves and debris follow the ground. */
  ground?: GroundSampler;
  /** Colours of the map's ground (debris and dust). */
  colours?: Partial<GroundColours>;
}

/** Cloud puff capacity at quality 1. */
const PUFF_CAP = 280;
/** Screen area (full screens) all puffs may cover, by particle scale: fill-rate limit. */
const puffBudget = (quality: number): number =>
  quality >= 1 ? Infinity : quality >= 0.5 ? 1.7 : 0.95;
/** Ground wave reach in blast radii, at full quality and on the budgeted tiers. */
const WAVE_REACH = { full: 2.3, budget: 1.75 };
/** Seconds a flash slot (light included) lives. */
const SLOT_LIFE = 0.5;
/** Seconds the white star burst shows. */
const STAR_LIFE = FLASH_LIFE * 0.45;
/** Seconds the ground shockwave takes to run out. */
const WAVE_LIFE = 0.55;

const DEFAULT_GROUND: GroundColours = {
  grass: PALETTE.grassTop,
  soil: PALETTE.soil,
  deepSoil: PALETTE.deepSoil,
  rock: PALETTE.rock,
  dust: 0xf0e2c6,
};

/** One reusable flash: optional light, star burst and ground wave. */
interface FlashSlot {
  light: THREE.PointLight | null;
  flash: FlashBurst;
  wave: GroundWave;
  age: number;
  radius: number;
  active: boolean;
}

/** Flash, fireball, toon smoke, sparks, debris and ground shockwave driven by explosions. */
export class ExplosionEffects {
  /** Attach this to `roots.effects`. */
  readonly group = new THREE.Group();
  /** Loop-compatible updater: advances effects by `dt`. */
  readonly updater: FrameUpdater;
  private readonly slots: FlashSlot[] = [];
  private readonly puffs: CloudPuffs;
  private readonly sparks: SparkStreaks;
  private readonly debris: DebrisKit;
  private readonly plane = new THREE.PlaneGeometry(1, 1);
  private readonly colours: GroundColours;
  private readonly ground: GroundSampler | null;
  private readonly quality: number;
  private readonly random: () => number;
  private nextSlot = 0;

  /** Creates the pools and (idle) flash slots. */
  constructor(opts: ExplosionEffectsOptions = {}) {
    this.quality = Math.max(0, opts.quality ?? 1);
    this.random = opts.random ?? Math.random;
    this.ground = opts.ground ?? null;
    this.colours = { ...DEFAULT_GROUND, ...opts.colours };
    const q = Math.max(0.1, this.quality);
    this.group.name = 'explosions';
    this.puffs = new CloudPuffs(Math.max(12, Math.floor(PUFF_CAP * q)), puffBudget(this.quality));
    this.sparks = new SparkStreaks(Math.max(12, Math.floor((opts.poolCapacity ?? 420) * q)));
    this.debris = new DebrisKit(q);
    this.group.add(this.puffs.mesh, this.sparks.mesh, ...this.debris.meshes);
    const lights = Math.max(0, Math.floor(opts.maxLights ?? 4));
    const n = Math.max(1, lights);
    for (let i = 0; i < n; i++) this.slots.push(this.makeSlot(i < lights));
    this.updater = (dt) => this.update(dt);
  }

  /** Number of flashes currently animating (never exceeds the slot count). */
  get activeFlashes(): number {
    return this.slots.filter((s) => s.active).length;
  }

  /** Number of live puffs, debris pieces and sparks. */
  get liveParticles(): number {
    return this.puffs.live + this.debris.live + this.sparks.live;
  }

  /** Total flash lights (the cap on simultaneous dynamic lights; 0 on mobile). */
  get lightCap(): number {
    return this.slots.filter((s) => s.light).length;
  }

  /** Spawns effects for every explosion event in `events`. */
  handleEvents(events: readonly SimEvent[]): void {
    for (const e of events) if (e.type === 'explosion') this.spawn(e);
  }

  /** Spawns one explosion, scaled by its radius and styled by its weapon. */
  spawn(e: ExplosionEvent): void {
    const radius = Math.max(0.1, e.radius);
    const prof = vfxFor(e.weaponId);
    const slot = this.slots[this.nextSlot];
    if (!slot) return;
    this.nextSlot = (this.nextSlot + 1) % this.slots.length;
    const burst = this.burst(e, radius);
    this.startSlot(slot, burst, prof);
    RECIPES[prof.style](burst, prof, this.colours);
    // Upload the birth state so the very first frame already shows the blast.
    this.advanceParticles(0);
  }

  /** Advances flashes and particles by `dt` seconds. */
  update(dt: number): void {
    for (const s of this.slots) {
      s.wave.advance(dt);
      if (!s.active) continue;
      s.age += dt;
      this.updateSlot(s);
    }
    this.advanceParticles(dt);
  }

  /** Frees GPU resources and detaches from the scene. */
  dispose(): void {
    for (const s of this.slots) {
      s.flash.dispose();
      s.wave.dispose();
      s.light?.removeFromParent();
      s.light?.dispose();
    }
    this.slots.length = 0;
    this.puffs.dispose();
    this.sparks.dispose();
    this.debris.dispose();
    this.plane.dispose();
    this.group.removeFromParent();
  }

  private advanceParticles(dt: number): void {
    this.puffs.advance(dt);
    this.sparks.advance(dt);
    this.debris.advance(dt);
  }

  private burst(e: ExplosionEvent, radius: number): Burst {
    const { x, y, z } = e.position;
    return {
      puffs: this.puffs,
      sparks: this.sparks,
      debris: this.debris,
      ground: this.ground ?? (() => y - radius * 0.3),
      random: this.random,
      quality: this.quality,
      x,
      y,
      z,
      radius,
    };
  }

  private makeSlot(withLight: boolean): FlashSlot {
    const flash = new FlashBurst(this.plane);
    const wave = new GroundWave();
    this.group.add(flash.mesh, wave.mesh);
    let light: THREE.PointLight | null = null;
    if (withLight) {
      light = new THREE.PointLight(PALETTE.sunLight, 0, 1, 2);
      // Always visible (at zero intensity): a change in light count recompiles every lit material.
      this.group.add(light);
    }
    return { light, flash, wave, age: 0, radius: 1, active: false };
  }

  private startSlot(s: FlashSlot, b: Burst, prof: WeaponVfx): void {
    s.active = true;
    s.age = 0;
    s.radius = b.radius;
    if (s.light) {
      s.light.position.set(b.x, b.y + b.radius * 0.7, b.z);
      s.light.distance = b.radius * 7;
      s.light.color.set(prof.flashColour);
    }
    const hot = prof.style === 'fire' ? 0xffb818 : prof.flashColour;
    s.flash.start(b.x, b.y + b.radius * 0.25, b.z, hot, this.random());
    const tint = prof.style === 'fire' ? this.colours.dust : prof.ringColour;
    const reach = this.quality >= 1 ? WAVE_REACH.full : WAVE_REACH.budget;
    s.wave.start(b, b.radius * reach, tint, WAVE_LIFE, b.ground, this.random());
    this.updateSlot(s);
  }

  private updateSlot(s: FlashSlot): void {
    s.flash.set(s.age / STAR_LIFE, s.radius * 1.05);
    const fade = Math.max(0, 1 - s.age / SLOT_LIFE);
    const punch = Math.max(0, 1 - s.age / FLASH_LIFE);
    if (s.light) s.light.intensity = s.radius * (34 * punch * punch + 14 * fade * fade);
    if (s.age < SLOT_LIFE) return;
    s.active = false;
    s.flash.set(1, 0);
    if (s.light) s.light.intensity = 0;
  }
}
