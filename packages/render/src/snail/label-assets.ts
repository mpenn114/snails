/** Shared geometry, materials and textures of the health bars, pips and name plates. */
import * as THREE from 'three';
import { PALETTE } from '../style/palette.js';
import { GLYPH_OUTLINES } from '../style/team-glyphs.js';

/** Creates a texture showing `text` (used for name tags), optionally edged in a team colour. */
export type LabelTextureFactory = (text: string, colour?: number) => THREE.Texture;

const css = (c: number): string => `#${c.toString(16).padStart(6, '0')}`;

function canvasTexture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) draw(ctx);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function outlined(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, max: number) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#211a33';
  ctx.strokeText(text, x, y, max);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(text, x, y, max);
}

/** Default factory: a chunky team-coloured name pill with a little pointer (browser only). */
export const canvasLabelFactory: LabelTextureFactory = (text, colour) =>
  canvasTexture(512, 128, (ctx) => {
    ctx.font = '900 62px "Trebuchet MS", "Nunito", sans-serif';
    const w = Math.min(484, Math.max(220, ctx.measureText(text).width + 100));
    const x = 256 - w / 2;
    const fill = colour === undefined ? PALETTE.uiInk : colour;
    const pill = (dy: number): void => {
      ctx.beginPath();
      ctx.roundRect(x, 10 + dy, w, 88, 44);
      ctx.moveTo(236, 96 + dy);
      ctx.lineTo(256, 118 + dy);
      ctx.lineTo(276, 96 + dy);
      ctx.closePath();
    };
    ctx.fillStyle = 'rgba(20,14,36,0.45)';
    pill(6);
    ctx.fill();
    pill(0);
    ctx.lineJoin = 'round';
    ctx.lineWidth = 12;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.fillStyle = css(fill);
    ctx.fill();
    const shade = ctx.createLinearGradient(0, 10, 0, 98);
    shade.addColorStop(0, 'rgba(255,255,255,0.35)');
    shade.addColorStop(0.5, 'rgba(255,255,255,0)');
    shade.addColorStop(1, 'rgba(0,0,0,0.22)');
    ctx.fillStyle = shade;
    ctx.fill();
    ctx.lineWidth = 11;
    outlined(ctx, text, 256, 57, 440);
  });

/** Draws a health number; null outside a browser (tests). */
function drawNumber(value: number): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  return canvasTexture(128, 64, (ctx) => {
    ctx.font = '900 52px "Trebuchet MS", "Nunito", sans-serif';
    ctx.lineWidth = 11;
    outlined(ctx, String(value), 64, 34, 120);
  });
}

/** Width of the health bar in metres. */
export const BAR_WIDTH = 1.2;
/** Height of the health fill in metres. */
export const BAR_FILL_H = 0.22;
/** Fill colour by health: healthy, hurt, critical (paired with the number and fill length). */
export const BAR_COLOURS = { ok: 0x6fdc4a, hurt: 0xffb52e, low: 0xff4757 } as const;

/** Fill colour for a health fraction. */
export function barColourFor(frac: number): number {
  return frac > 0.5 ? BAR_COLOURS.ok : frac > 0.25 ? BAR_COLOURS.hurt : BAR_COLOURS.low;
}

/** Radius (m) of the team pips. */
const PIP_R = 0.25;
/** Number of distinct team pip shapes. */
export const PIP_SHAPE_COUNT = GLYPH_OUTLINES.length;

/** A rounded rectangle from x = 0 to `w`, centred on y. */
function rounded(w: number, h: number, r: number, z = 0): THREE.BufferGeometry {
  const s = new THREE.Shape();
  const y = h / 2;
  s.moveTo(r, -y);
  s.lineTo(w - r, -y);
  s.quadraticCurveTo(w, -y, w, -y + r);
  s.lineTo(w, y - r);
  s.quadraticCurveTo(w, y, w - r, y);
  s.lineTo(r, y);
  s.quadraticCurveTo(0, y, 0, y - r);
  s.lineTo(0, -y + r);
  s.quadraticCurveTo(0, -y, r, -y);
  return new THREE.ShapeGeometry(s, 4).translate(0, 0, z);
}

const overlay = (color: number): THREE.MeshBasicMaterial =>
  new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true, toneMapped: false });

/** Geometry and static materials shared by every label stack. */
export class LabelAssets {
  /** Fill quad anchored at its left edge (scale.x = fraction). */
  readonly barFill = rounded(BAR_WIDTH, BAR_FILL_H, 0.07);
  /** Dark track behind the fill. */
  readonly barTrack = rounded(BAR_WIDTH + 0.07, BAR_FILL_H + 0.07, 0.11, -0.001).translate(
    -0.035,
    0,
    0,
  );
  /** Team-coloured frame around the track. */
  readonly barFrame = rounded(BAR_WIDTH + 0.17, BAR_FILL_H + 0.17, 0.16, -0.002).translate(
    -0.085,
    0,
    0,
  );
  /** Light halo shown around the active snail's bar. */
  readonly barHalo = rounded(BAR_WIDTH + 0.27, BAR_FILL_H + 0.27, 0.2, -0.003).translate(
    -0.135,
    0,
    0,
  );
  /** Health number quad, centred. */
  readonly number = new THREE.PlaneGeometry(0.56, 0.28);
  /** Team shape pips (one per team slot, wrapping) for colour-blind-safe identification. */
  readonly pips: THREE.BufferGeometry[] = GLYPH_OUTLINES.map(
    (pts) =>
      new THREE.ShapeGeometry(
        new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x * PIP_R, y * PIP_R))),
      ),
  );
  readonly pipMat = overlay(PALETTE.uiInk);
  readonly barTrackMat = overlay(PALETTE.uiInk);
  readonly haloMat = overlay(0xffffff);
  /** The white chunk that drains after a hit. */
  readonly chunkMat = overlay(0xfff2cf);

  private readonly numbers = new Map<number, THREE.Texture | null>();

  /** The texture of a health value, shared by every snail showing it. */
  numberTexture(value: number): THREE.Texture | null {
    let t = this.numbers.get(value);
    if (t === undefined) {
      t = drawNumber(value);
      this.numbers.set(value, t);
    }
    return t;
  }

  /** Frees the shared resources. */
  dispose(): void {
    for (const t of this.numbers.values()) t?.dispose();
    this.numbers.clear();
    for (const g of [
      this.barFill,
      this.barTrack,
      this.barFrame,
      this.barHalo,
      this.number,
      ...this.pips,
    ])
      g.dispose();
    for (const m of [this.pipMat, this.barTrackMat, this.haloMat, this.chunkMat]) m.dispose();
  }
}
