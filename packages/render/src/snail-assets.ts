import { createToonMaterial } from './style/materials.js';
import { applySkinFinish, skinFinishForTier } from './snail/body-sheen.js';
import {
  createContactShadowGeometry,
  createContactShadowMaterial,
} from './snail/contact-shadow.js';
import { PALETTE } from './style/palette.js';
import { buildSnailBody, type SnailBodyParts } from './snail/body-geometry.js';
import { buildShellGeometry, shellParamsFromSeed, type ShellLod } from './snail/shell-geometry.js';
import type { ShellMaterialKind } from './research/shell-look.js';
import { createShellMaterial, shellMaterialKey } from './snail/shell-material.js';
import type { QualityTier } from './quality.js';
import * as THREE from 'three';

/** Snail level of detail for a quality tier: full on high/medium, cheap on low/mobile. */
export function snailLodForTier(tier: QualityTier): ShellLod {
  return tier === 'high' || tier === 'medium' ? 0 : 1;
}

/** Options of {@link SnailAssets}. */
export interface SnailAssetsOptions {
  /** Quality tier; picks the level of detail and the toon variant (default high). */
  tier?: QualityTier;
  /** Overrides the level of detail derived from the tier. */
  lod?: ShellLod;
}

/** Creates a texture showing `text` (used for name tags), optionally edged in a team colour. */
export type LabelTextureFactory = (text: string, colour?: number) => THREE.Texture;

/** Default factory: draws the text on a dark backing plate with a team-coloured edge (browser only). */
export const canvasLabelFactory: LabelTextureFactory = (text, colour) => {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const edge = colour === undefined ? '#ffffff' : `#${colour.toString(16).padStart(6, '0')}`;
    ctx.beginPath();
    ctx.roundRect(8, 16, 496, 96, 40);
    ctx.fillStyle = 'rgba(14,16,20,0.82)';
    ctx.fill();
    ctx.lineWidth = 10;
    ctx.strokeStyle = edge;
    ctx.stroke();
    ctx.font = 'bold 66px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 10;
    ctx.strokeStyle = 'rgba(0,0,0,0.9)';
    ctx.strokeText(text, 256, 66, 440);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(text, 256, 66, 440);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
};

/** Width of the health bar in metres. */
export const BAR_WIDTH = 1.2;
/** Height of the health fill in metres. */
export const BAR_FILL_H = 0.2;
/** Fill colour by health: healthy, hurt, critical (paired with the fill length, not colour alone). */
export const BAR_COLOURS = { ok: 0x7ed957, hurt: 0xf2b134, low: 0xe5484d } as const;

/** Fill colour for a health fraction. */
export function barColourFor(frac: number): number {
  return frac > 0.5 ? BAR_COLOURS.ok : frac > 0.25 ? BAR_COLOURS.hurt : BAR_COLOURS.low;
}

const circle = (n: number, r: number, rot = 0): [number, number][] =>
  Array.from({ length: n }, (_, i) => {
    const a = rot + (i / n) * Math.PI * 2;
    return [Math.cos(a) * r, Math.sin(a) * r];
  });
const star = (): [number, number][] =>
  Array.from({ length: 10 }, (_, i) => {
    const a = Math.PI / 2 + (i / 10) * Math.PI * 2;
    const r = i % 2 === 0 ? 0.24 : 0.1;
    return [Math.cos(a) * r, Math.sin(a) * r];
  });
/** Outlines (about 0.5 m wide) of the per-team shape pips: circle, square, triangle, diamond, star, hexagon. */
const PIP_SHAPES: [number, number][][] = [
  circle(20, 0.22),
  circle(4, 0.3, Math.PI / 4),
  circle(3, 0.3, Math.PI / 2),
  circle(4, 0.3),
  star(),
  circle(6, 0.25),
];
/** Number of distinct team pip shapes. */
export const PIP_SHAPE_COUNT = PIP_SHAPES.length;

/** Geometries and materials shared by every snail in a layer. */
export class SnailAssets {
  /** Body, eye stalks and pupil geometry for this level of detail. */
  readonly parts: SnailBodyParts;
  /** Torso with tail and head (vertex colours). */
  readonly body: THREE.BufferGeometry;
  readonly ring = new THREE.RingGeometry(0.7, 0.85, 24);
  /** Fill quad anchored at its left edge (scale.x = fraction). */
  readonly barFill = new THREE.PlaneGeometry(BAR_WIDTH, BAR_FILL_H).translate(BAR_WIDTH / 2, 0, 0);
  /** Dark track behind the fill. */
  readonly barTrack = new THREE.PlaneGeometry(BAR_WIDTH + 0.08, BAR_FILL_H + 0.08).translate(
    BAR_WIDTH / 2,
    0,
    -0.001,
  );
  /** Team-coloured frame around the track. */
  readonly barFrame = new THREE.PlaneGeometry(BAR_WIDTH + 0.2, BAR_FILL_H + 0.2).translate(
    BAR_WIDTH / 2,
    0,
    -0.002,
  );
  /** Light halo shown around the active snail's bar. */
  readonly barHalo = new THREE.PlaneGeometry(BAR_WIDTH + 0.34, BAR_FILL_H + 0.34).translate(
    BAR_WIDTH / 2,
    0,
    -0.003,
  );
  /** Team shape pips (one per team slot, wrapping) for colour-blind-safe identification. */
  readonly pips: THREE.BufferGeometry[] = PIP_SHAPES.map(
    (pts) => new THREE.ShapeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)))),
  );
  readonly pipMat = new THREE.MeshBasicMaterial({
    color: PALETTE.uiInk,
    depthTest: false,
    transparent: true,
  });
  readonly bodyMat: THREE.MeshToonMaterial;
  /** Soft blob drawn on the ground under each snail (grounding). */
  readonly contactMat: THREE.MeshBasicMaterial;
  readonly contactGeometry = createContactShadowGeometry();
  /** Material of the eye stalks and eyeballs (vertex colours). */
  readonly eyeMat: THREE.MeshToonMaterial;
  readonly ringMat = new THREE.MeshBasicMaterial({
    color: PALETTE.uiPaper,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.9,
  });
  readonly barTrackMat = new THREE.MeshBasicMaterial({
    color: PALETTE.uiInk,
    depthTest: false,
    transparent: true,
  });
  readonly haloMat = new THREE.MeshBasicMaterial({
    color: PALETTE.uiPaper,
    depthTest: false,
    transparent: true,
  });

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
    this.bodyMat = createToonMaterial({
      color: 0xffffff,
      vertexColors: true,
      rim: 0.35,
      soft: true,
      tier: this.tier,
    });
    applySkinFinish(this.bodyMat, skinFinishForTier(this.tier));
    this.eyeMat = createToonMaterial({ color: 0xffffff, vertexColors: true, tier: this.tier });
    this.contactMat = createContactShadowMaterial();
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
    const geos = [
      this.body,
      this.ring,
      this.contactGeometry,
      ...this.parts.stalks,
      this.parts.pupil,
      this.parts.lid,
    ];
    for (const g of [
      ...geos,
      ...this.shells.values(),
      this.barFill,
      this.barTrack,
      this.barFrame,
      this.barHalo,
      ...this.pips,
    ])
      g.dispose();
    this.shells.clear();
    const mats = [this.bodyMat, this.eyeMat, this.ringMat, this.contactMat];
    for (const m of [...mats, ...this.shellMats.values()]) m.dispose();
    this.barTrackMat.dispose();
    this.haloMat.dispose();
    this.pipMat.dispose();
    this.shellMats.clear();
  }
}
