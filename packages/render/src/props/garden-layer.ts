/** Instanced grass and hero dressing drawn from code-built geometry; cosmetic only. */
import * as THREE from 'three';
import type { SdfGrid, TerrainStyle } from '@snails/core';
import { PALETTE, TERRAIN_THEMES } from '../style/palette.js';
import { buildOriginalHeightMap } from '../terrain/original-height.js';
import { DRESS_KINDS, type DressKind, type DressName } from './dressing-catalog.js';
import { planDressing, planTufts, type Spot, type TuftSpot } from './dressing-plan.js';
import { createGardenMaterial, type WindClock } from './garden-material.js';
import { GardenBatch } from './garden-batch.js';
import { clover, grassTuft } from './models-flora.js';
import { seedFromGrid } from './prop-plan.js';

/** Options for {@link GardenLayer}. */
export interface GardenLayerOptions {
  grid: SdfGrid;
  waterLevel: number;
  style: TerrainStyle;
  /** The tier's prop budget; grass and vignette counts scale from it. */
  propCount: number;
  shadows?: boolean;
  /** No sway and no falling when true; defaults to the system preference. */
  reducedMotion?: boolean;
}

/** Grass tufts and vignettes per unit of the tier's prop budget. */
const TUFTS_PER_PROP = 22;
const PROPS_PER_CLUSTER = 26;

function systemReducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Grass, clover and themed hero props for one match. Never read by the simulation. */
export class GardenLayer {
  readonly group = new THREE.Group();
  private readonly batches: GardenBatch[] = [];
  private readonly wind: WindClock = { value: 0 };
  private readonly still: boolean;
  private built = false;

  /** Nothing is drawn until {@link build}. */
  constructor(private readonly opts: GardenLayerOptions) {
    this.group.name = 'garden';
    this.still = opts.reducedMotion ?? systemReducedMotion();
  }

  /** Pieces still standing. */
  get count(): number {
    return this.batches.reduce((n, b) => n + b.standing, 0);
  }

  /** Plans and creates every instanced mesh; `avoid` are snail positions. */
  build(avoid: readonly { x: number; y: number; z: number }[] = []): void {
    if (this.built) return;
    this.built = true;
    const { grid, style, waterLevel, propCount } = this.opts;
    const plan = {
      ...{ grid, style, waterLevel, avoid },
      seed: seedFromGrid(grid),
      heights: buildOriginalHeightMap(grid),
    };
    const tufts = planTufts(plan, Math.round(propCount * TUFTS_PER_PROP));
    this.addTufts(
      grassTuft(),
      tufts.filter((t) => !t.clover),
      0.11,
    );
    this.addTufts(
      clover(),
      tufts.filter((t) => t.clover),
      0.07,
    );
    const dressing = planDressing(plan, Math.round(propCount / PROPS_PER_CLUSTER));
    const names = [...new Set(dressing.map((d) => d.name))];
    for (const name of names)
      this.addKind(
        name,
        dressing.filter((d) => d.name === name),
      );
  }

  private addTufts(geometry: THREE.BufferGeometry, spots: TuftSpot[], sway: number): void {
    if (spots.length === 0) return geometry.dispose();
    const theme = TERRAIN_THEMES[this.opts.style];
    const lush = new THREE.Color(theme.grass ?? PALETTE.grassTop);
    const dry = lush.clone().multiply(new THREE.Color().setRGB(1.3, 1.06, 0.6));
    const material = createGardenMaterial({ wind: this.wind, sway });
    const batch = new GardenBatch(geometry, material, spots, { lean: 0.8, falls: false });
    const c = new THREE.Color();
    spots.forEach((s, i) => batch.mesh.setColorAt(i, c.copy(lush).lerp(dry, s.dry)));
    batch.mesh.receiveShadow = this.opts.shadows ?? false;
    batch.mesh.userData['thinnable'] = true;
    this.add(batch);
  }

  private addKind(name: DressName, spots: Spot[]): void {
    const kind: DressKind = DRESS_KINDS[name];
    const tall = kind.height > 0.9;
    const material = createGardenMaterial({
      wind: this.wind,
      sway: kind.sway ?? 0,
      fade: tall,
      ...(kind.glow ? { glow: kind.glow } : {}),
    });
    const batch = new GardenBatch(kind.build(), material, spots, {
      lean: kind.flat ? 1 : 0.2,
      falls: !this.still,
      ...(tall ? { fadeRadius: kind.radius, fadeHeight: kind.height } : {}),
    });
    batch.big = true;
    batch.mesh.castShadow = this.opts.shadows ?? false;
    batch.mesh.receiveShadow = batch.mesh.castShadow;
    this.add(batch);
  }

  private add(batch: GardenBatch): void {
    this.batches.push(batch);
    this.group.add(batch.mesh);
  }

  /**
   * Per frame: wind, ground checks (a slice at a time), falling pieces and fading of tall props
   * that stand between the camera and a snail.
   */
  update(dt: number, snails: readonly { x: number; y: number; z: number }[]): void {
    if (!this.still) this.wind.value += dt;
    for (const b of this.batches) {
      b.check(this.opts.grid);
      b.animate(dt);
      b.fade(snails);
    }
  }

  /** Removes every piece the test picks out. */
  clear(inside: (spot: { x: number; z: number }) => boolean): void {
    for (const b of this.batches) b.clear(inside);
  }

  /** Checks every piece at once (tests and tools). */
  pruneNow(): void {
    for (const b of this.batches) b.check(this.opts.grid, Infinity);
  }

  /** Enables or disables hero prop shadows. */
  setShadows(on: boolean): void {
    for (const b of this.batches) {
      b.mesh.receiveShadow = on;
      if (b.big) b.mesh.castShadow = on;
    }
  }

  /** Frees meshes, geometry and materials. */
  dispose(): void {
    for (const b of this.batches) b.dispose();
    this.batches.length = 0;
    this.group.clear();
    this.group.removeFromParent();
  }
}
