import * as THREE from 'three';
import type { QualityTier } from './quality.js';
import type { ShellMaterialKind } from './research/shell-look.js';
import { MarkerAssets } from './snail/active-marker.js';
import { buildSnailBody, type SnailBodyParts } from './snail/body-geometry.js';
import {
  createContactShadowGeometry,
  createContactShadowMaterial,
} from './snail/contact-shadow.js';
import { buildCross } from './snail/eyes.js';
import { buildHat, type HatId, type HatModel } from './snail/hats/index.js';
import { LabelAssets } from './snail/label-assets.js';
import { buildMouth, type MouthShape } from './snail/mouth.js';
import { buildShellGeometry, shellParamsFromSeed, type ShellLod } from './snail/shell-geometry.js';
import { createShellMaterial, shellMaterialKey } from './snail/shell-material.js';
import { buildStars } from './snail/stars.js';
import { createToonMaterial } from './style/materials.js';

export * from './snail/label-assets.js';

/** Snail level of detail for a quality tier: full on high, cheap on medium/low/mobile. */
export function snailLodForTier(tier: QualityTier): ShellLod {
  return tier === 'high' ? 0 : 1;
}

/** Options of {@link SnailAssets}. */
export interface SnailAssetsOptions {
  /** Quality tier; picks the level of detail and the toon variant (default high). */
  tier?: QualityTier;
  /** Overrides the level of detail derived from the tier. */
  lod?: ShellLod;
}

/** Geometries and materials shared by every snail in a layer. */
export class SnailAssets {
  /** Body, eye stalks, iris and lid geometry for this level of detail. */
  readonly parts: SnailBodyParts;
  /** Torso with tail and head (vertex colours). */
  readonly body: THREE.BufferGeometry;
  /** Health bar, pip and number resources. */
  readonly labels = new LabelAssets();
  /** Active-snail marker resources. */
  readonly marker = new MarkerAssets();
  /** Knocked-out cross eyes. */
  readonly cross = buildCross();
  /** Stars circling a dizzy head. */
  readonly stars = buildStars();
  /** Soft blob drawn on the ground under each snail (grounding). */
  readonly contactMat: THREE.MeshBasicMaterial;
  readonly contactGeometry = createContactShadowGeometry();
  /** Material of the eye stalks, eyeballs and lids (vertex colours). */
  readonly eyeMat: THREE.MeshToonMaterial;
  /** Unshaded, so iris and highlights stay bright and glossy. */
  readonly irisMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  readonly mouthMat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  readonly starMat = new THREE.MeshBasicMaterial({ color: 0xffe14a });
  /** Material of every hat (vertex colours). */
  readonly hatMat: THREE.MeshToonMaterial;

  private readonly mouths = new Map<MouthShape, THREE.BufferGeometry>();
  private readonly hats = new Map<HatId, HatModel>();
  private readonly shells = new Map<number, THREE.BufferGeometry>();
  private readonly shellMats = new Map<string, THREE.MeshToonMaterial>();
  /** Level of detail of the body and shell (0 = full, 1 = cheap mobile). */
  readonly shellLod: ShellLod;
  /** Quality tier the toon materials are built for. */
  readonly tier: QualityTier;

  /** @param opts - Quality tier / level of detail. */
  constructor(opts: SnailAssetsOptions = {}) {
    this.tier = opts.tier ?? 'high';
    this.shellLod = opts.lod ?? snailLodForTier(this.tier);
    this.parts = buildSnailBody(this.shellLod);
    this.body = this.parts.body;
    const toon = { color: 0xffffff, vertexColors: true, tier: this.tier, soft: true, rim: 0.25 };
    this.eyeMat = createToonMaterial(toon);
    this.hatMat = createToonMaterial(toon);
    this.hatMat.side = THREE.DoubleSide;
    this.contactMat = createContactShadowMaterial();
  }

  /** Geometry of a mouth expression (built once). */
  mouth(shape: MouthShape): THREE.BufferGeometry {
    let g = this.mouths.get(shape);
    if (!g) {
      g = buildMouth(shape, this.shellLod === 0 ? 18 : 8);
      this.mouths.set(shape, g);
    }
    return g;
  }

  /** A hat model (built once). */
  hat(id: HatId): HatModel {
    let h = this.hats.get(id);
    if (!h) {
      h = buildHat(id, this.shellLod);
      this.hats.set(id, h);
    }
    return h;
  }

  /** Shared shell material for a team colour, pattern id and look (cached; crack damage is per snail, see SnailMesh). */
  shellMaterial(
    colour: number,
    pattern: number,
    kind: ShellMaterialKind | null = null,
  ): THREE.MeshToonMaterial {
    const opts = { colour, pattern, kind, tier: this.tier };
    const key = shellMaterialKey(opts);
    let m = this.shellMats.get(key);
    if (!m) {
      m = createShellMaterial(opts);
      this.shellMats.set(key, m);
    }
    return m;
  }

  /**
   * Fresh (uncached) shell material owned by one snail so it can carry its own crack-damage
   * uniform. All such materials share one shader program (same program cache key).
   */
  ownedShellMaterial(
    colour: number,
    pattern: number,
    kind: ShellMaterialKind | null,
    damage: number,
  ): THREE.MeshToonMaterial {
    return createShellMaterial({ colour, pattern, kind, damage, tier: this.tier });
  }

  /** Number of distinct shell materials created so far. */
  get shellMaterialCount(): number {
    return this.shellMats.size;
  }

  /** Returns the shell geometry for `seed`, built once and cached (shared by equal seeds). */
  shellGeometry(seed: number): THREE.BufferGeometry {
    let g = this.shells.get(seed);
    if (!g) {
      g = buildShellGeometry(shellParamsFromSeed(seed), this.shellLod);
      this.shells.set(seed, g);
    }
    return g;
  }

  /** Frees all shared GPU resources. */
  dispose(): void {
    const { stalks, pupil, lid, lidShut } = this.parts;
    const geos = [
      this.body,
      this.cross,
      this.stars,
      this.contactGeometry,
      ...stalks,
      pupil,
      lid,
      lidShut,
    ];
    for (const g of [...geos, ...this.shells.values(), ...this.mouths.values()]) g.dispose();
    for (const h of this.hats.values()) {
      h.body.dispose();
      h.spinner?.dispose();
    }
    this.shells.clear();
    this.mouths.clear();
    this.hats.clear();
    const mats = [this.eyeMat, this.hatMat, this.irisMat, this.mouthMat, this.starMat];
    for (const m of [...mats, this.contactMat, ...this.shellMats.values()]) m.dispose();
    this.labels.dispose();
    this.marker.dispose();
    this.shellMats.clear();
  }
}
