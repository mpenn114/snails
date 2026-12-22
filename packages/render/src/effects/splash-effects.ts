import * as THREE from 'three';
import type { FrameUpdater, RenderState } from '../render-loop.js';
import { CloudPuffs, PUFF_KIND } from './cloud-puffs.js';
import { SparkStreaks } from './spark-streaks.js';
import { WaterRing } from './water-ring.js';

/** Something that can fall into the water: an id and a position. */
export interface Floater {
  id: string;
  x: number;
  y: number;
  z: number;
}

/** A splash to show: where (on the water surface) and how big. */
export interface Splash {
  x: number;
  z: number;
  /** Ring end radius in metres. */
  radius: number;
}

/** A thing that disappears within this height (m) above the water is taken to have sunk in it. */
const VANISH_MARGIN = 0.4;

/**
 * Pure detector: remembers each id's last position and reports one splash when it crosses down
 * through the surface, or vanishes while just above or below it (a projectile that is removed on
 * entering the water). Cosmetic only; reads positions, never feeds anything back.
 */
export class SplashTracker {
  private last = new Map<string, Floater>();

  /** Compares `items` with the previous call and returns the new splashes. */
  update(items: readonly Floater[], level: number, radius: number): Splash[] {
    const out: Splash[] = [];
    const next = new Map<string, Floater>();
    for (const it of items) {
      const prev = this.last.get(it.id);
      if (prev && prev.y > level && it.y <= level) out.push({ x: it.x, z: it.z, radius });
      next.set(it.id, it);
    }
    for (const [id, prev] of this.last) {
      if (!next.has(id) && prev.y <= level + VANISH_MARGIN) {
        out.push({ x: prev.x, z: prev.z, radius });
      }
    }
    this.last = next;
    return out;
  }

  /** Forgets everything (no splash fires for what was tracked). */
  reset(): void {
    this.last.clear();
  }
}

/** Ring seconds. */
const RING_LIFE = 1.2;
const RING_SLOTS = 12;
const PROJECTILE_RADIUS = 1.3;
const SNAIL_RADIUS = 2.1;

/** Options for {@link SplashEffects}. */
export interface SplashEffectsOptions {
  /** World Y of the water surface. */
  level: number;
  /** Tier particle multiplier (scales droplet counts). */
  quality?: number;
  /** Random source (inject for deterministic captures). */
  random?: () => number;
}

/** Water columns, spray, droplets and foam rings where projectiles and snails hit the sea. */
export class SplashEffects {
  /** Attach this to `roots.effects`. */
  readonly group = new THREE.Group();
  /** Loop-compatible updater: detects water entries from the render state and animates. */
  readonly updater: FrameUpdater;
  private readonly rings: WaterRing[] = [];
  private readonly plane = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  private readonly puffs: CloudPuffs;
  private readonly drops: SparkStreaks;
  private readonly projectiles = new SplashTracker();
  private readonly snails = new SplashTracker();
  private level: number;
  private readonly quality: number;
  private readonly random: () => number;
  private next = 0;

  /** Creates the pooled rings, spray and droplets (all idle). */
  constructor(opts: SplashEffectsOptions) {
    this.level = opts.level;
    this.quality = Math.min(1, Math.max(0.2, opts.quality ?? 1));
    this.random = opts.random ?? Math.random;
    this.group.name = 'splashes';
    for (let i = 0; i < RING_SLOTS; i++) {
      const ring = new WaterRing(this.plane);
      this.rings.push(ring);
      this.group.add(ring.mesh);
    }
    this.puffs = new CloudPuffs(Math.round(90 * this.quality));
    this.drops = new SparkStreaks(Math.round(160 * this.quality));
    this.group.add(this.puffs.mesh, this.drops.mesh);
    this.updater = (dt, state) => {
      if (state) {
        this.level = state.snapshot.terrain.waterLevel;
        this.detect(state);
      }
      this.advance(dt);
    };
  }

  /** Number of rings currently animating. */
  get activeRings(): number {
    return this.rings.filter((r) => r.active).length;
  }

  /** Number of live droplets. */
  get liveDroplets(): number {
    return this.drops.live;
  }

  /** Starts a splash at (x, z) on the water surface. */
  spawn(splash: Splash): void {
    // Drawn larger than life so a drowning reads from across the room.
    const s = { ...splash, radius: splash.radius * 1.4 };
    this.ring(s.x, s.z, s.radius * 2.1, 0, 1);
    this.ring(s.x, s.z, s.radius * 1.2, 0.18, 0.8);
    this.column(s);
    this.spray(s);
    this.advanceParticles(0);
  }

  private ring(x: number, z: number, radius: number, delay: number, strength: number): void {
    const ring = this.rings[this.next] as WaterRing;
    this.next = (this.next + 1) % this.rings.length;
    ring.start(x, this.level + 0.06, z, radius, RING_LIFE, delay, strength, this.random());
  }

  /** The tall central jet and the crown of foam round its foot. */
  private column(s: Splash): void {
    const R = s.radius;
    const r = this.random;
    const n = Math.max(4, Math.round(18 * this.quality));
    for (let i = 0; i < n; i++) {
      const jet = i < n / 2;
      const a = r() * Math.PI * 2;
      const out = jet ? r() * R * 0.15 : R * (0.3 + 0.3 * r());
      const push = jet ? r() * 0.3 : 0.8 + r();
      const rise = jet ? (i / (n / 2)) * R * 3.6 + 1.5 : 1.4 + r() * 1.8;
      this.puffs.emit(
        {
          x: s.x + Math.cos(a) * out,
          y: this.level + R * 0.1,
          z: s.z + Math.sin(a) * out,
          vx: Math.cos(a) * push * R,
          vy: rise * Math.max(0.8, R * 0.75),
          vz: Math.sin(a) * push * R,
          from: R * (jet ? 0.24 : 0.18),
          to: R * (jet ? 0.34 : 0.36),
          life: jet ? 0.7 + r() * 0.35 : 0.55 + r() * 0.3,
          drag: 1.4,
          gravity: 9,
          colour: jet ? 0xe4f8ff : 0xffffff,
          colourEnd: 0x9bdcf4,
          alpha: 0.96,
          kind: PUFF_KIND.smoke,
          erodeFrom: 0.3,
          floorY: this.level,
          stretch: jet ? 1.45 : 0.9,
        },
        r(),
      );
    }
  }

  private spray(s: Splash): void {
    const r = this.random;
    const n = Math.round(26 * s.radius * this.quality);
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2;
      const out = (0.5 + r() * 2.4) * s.radius;
      this.drops.emit({
        x: s.x,
        y: this.level + 0.1,
        z: s.z,
        vx: Math.cos(a) * out,
        vy: (2.5 + r() * 5) * Math.sqrt(s.radius),
        vz: Math.sin(a) * out,
        life: 0.55 + r() * 0.55,
        width: 0.035 + r() * 0.05,
        trail: 0.05,
        gravity: 14,
        drag: 0.3,
        colour: i % 3 === 0 ? 0xffffff : 0xbfeaff,
        gain: 1.1,
      });
    }
  }

  private detect(state: RenderState): void {
    const snap = state.snapshot;
    const shots: Floater[] = snap.projectiles.map((p) => ({ id: p.id, ...flat(p.position) }));
    for (const s of this.projectiles.update(shots, this.level, PROJECTILE_RADIUS)) this.spawn(s);
    const bodies: Floater[] = [];
    for (const t of snap.teams) {
      for (const sn of t.snails) bodies.push({ id: sn.id, ...flat(sn.position) });
    }
    for (const s of this.snails.update(bodies, this.level, SNAIL_RADIUS)) this.spawn(s);
  }

  private advance(dt: number): void {
    for (const r of this.rings) r.advance(dt);
    this.advanceParticles(dt);
  }

  private advanceParticles(dt: number): void {
    this.puffs.advance(dt);
    this.drops.advance(dt);
  }

  /** Frees GPU resources and detaches from the scene. */
  dispose(): void {
    for (const r of this.rings) r.dispose();
    this.puffs.dispose();
    this.drops.dispose();
    this.plane.dispose();
    this.group.removeFromParent();
  }
}

function flat(p: { x: number; y: number; z: number }): { x: number; y: number; z: number } {
  return { x: p.x, y: p.y, z: p.z };
}
