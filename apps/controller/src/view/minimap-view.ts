import type { GameSnapshot } from '@snails/core';
import {
  RefreshGate,
  makeProjection,
  minimapDots,
  sampleHeights,
  silhouetteRgba,
  windArrow,
} from './minimap';
import type { HeightGridLike, MinimapDot, MinimapProjection } from './minimap';

const SAMPLES = 64;
const SIZE = 112;

/** Half the opening of the view cone (radians) and its reach (pixels). */
const CONE = 0.45;
const CONE_REACH = 30;

/** Shows where the active snail looks: a fading view cone and a pointed nose on its dot. */
function drawLook(ctx: CanvasRenderingContext2D, d: MinimapDot): void {
  if (!d.look) return;
  const { x, y } = d;
  const { dx, dy } = d.look;
  const angle = Math.atan2(dy, dx);
  const fade = ctx.createRadialGradient(x, y, 3, x, y, CONE_REACH);
  fade.addColorStop(0, 'rgba(255,255,255,.75)');
  fade.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = fade;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.arc(x, y, CONE_REACH, angle - CONE, angle + CONE);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.strokeStyle = '#2b2438';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x + dx * 12, y + dy * 12);
  ctx.lineTo(x + dx * 3 - dy * 5.5, y + dy * 3 + dx * 5.5);
  ctx.lineTo(x + dx * 3 + dy * 5.5, y + dy * 3 - dx * 5.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

/** Draws one marker; each kind has its own shape so colour is not the only cue. */
function drawMarker(ctx: CanvasRenderingContext2D, d: MinimapDot): void {
  const { x, y } = d;
  ctx.fillStyle = d.colour;
  ctx.strokeStyle = '#2b2438';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  if (d.kind === 'crate') ctx.rect(x - 3.5, y - 3.5, 7, 7);
  else if (d.kind === 'barrel') {
    ctx.moveTo(x, y - 4.5);
    ctx.lineTo(x + 4.5, y + 3.5);
    ctx.lineTo(x - 4.5, y + 3.5);
    ctx.closePath();
  } else if (d.kind === 'mushroom') ctx.arc(x, y + 1.5, 4.5, Math.PI, Math.PI * 2);
  else ctx.arc(x, y, d.kind === 'projectile' ? 2 : d.active ? 5 : 3.5, 0, Math.PI * 2);
  if (d.kind === 'mushroom') ctx.closePath();
  ctx.fill();
  if (d.kind === 'snail' && d.active) {
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.stroke();
  } else if (d.kind !== 'snail' && d.kind !== 'projectile') {
    if (d.kind === 'mine') ctx.strokeStyle = '#ff5a4a';
    ctx.stroke();
  }
}

/** The snapshot with one snail turned as its own player has it. */
function withFacing(
  snapshot: GameSnapshot,
  local: { snailId: string; facing: number } | null,
): GameSnapshot {
  if (!local) return snapshot;
  const turn = (s: GameSnapshot['teams'][number]['snails'][number]): typeof s =>
    s.id === local.snailId ? { ...s, facing: local.facing } : s;
  return { ...snapshot, teams: snapshot.teams.map((t) => ({ ...t, snails: t.snails.map(turn) })) };
}

/** Minimap options. */
export interface MinimapOptions {
  /** Called with the tapped world position. */
  onTap: (x: number, z: number) => void;
  now?: () => number;
  /** Minimum ms between terrain re-samples. */
  terrainIntervalMs?: number;
}

/**
 * Top-down minimap canvas: terrain silhouette (re-sampled at most every `terrainIntervalMs`
 * after a carve), snail/projectile dots, the active snail's view
 * cone, wind arrow. Tapping reports the world position.
 */
export class MinimapView {
  readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly terrain: HTMLCanvasElement;
  private readonly gate: RefreshGate;
  private proj: MinimapProjection;
  private last: GameSnapshot | null = null;
  private local: { snailId: string; facing: number } | null = null;
  private grid: HeightGridLike | null = null;
  private readonly onPointer = (e: PointerEvent): void => {
    const r = this.canvas.getBoundingClientRect();
    const p = this.proj.toWorld(
      ((e.clientX - r.left) / r.width) * SIZE,
      ((e.clientY - r.top) / r.height) * SIZE,
    );
    this.opts.onTap(p.x, p.z);
  };

  constructor(
    doc: Document,
    private readonly opts: MinimapOptions,
  ) {
    this.canvas = doc.createElement('canvas');
    this.canvas.width = SIZE;
    this.canvas.height = SIZE;
    this.canvas.style.cssText = `width:${SIZE}px;height:${SIZE}px;pointer-events:auto;touch-action:none;background:rgba(var(--snl-ink-rgb),0.7);border-radius:20px;border:2.5px solid rgba(var(--snl-paper-rgb),.4);box-sizing:border-box;box-shadow:0 4px 12px rgba(0,0,0,.3)`;
    this.ctx = this.canvas.getContext('2d');
    this.terrain = doc.createElement('canvas');
    this.terrain.width = SAMPLES;
    this.terrain.height = SAMPLES;
    this.gate = new RefreshGate(
      opts.terrainIntervalMs ?? 500,
      opts.now ?? (() => performance.now()),
    );
    this.proj = makeProjection(1, 1, SIZE, SIZE);
    this.canvas.addEventListener('pointerdown', this.onPointer);
  }

  /** Sets the terrain to sample (the render-owned replica grid). */
  setGrid(grid: HeightGridLike): void {
    this.grid = grid;
    this.proj = makeProjection(
      (grid.nx - 1) * grid.cellSize,
      (grid.nz - 1) * grid.cellSize,
      SIZE,
      SIZE,
    );
    this.gate.request();
  }

  /** Marks the terrain changed (a carve or collapse event). */
  terrainChanged(): void {
    this.gate.request();
  }

  /**
   * Turns one snail's view cone at once as its player aims, ahead of the server; null follows
   * the snapshot again. Direction only: nothing about where a shot would land.
   */
  look(local: { snailId: string; facing: number } | null): void {
    if (local?.snailId === this.local?.snailId && local?.facing === this.local?.facing) return;
    this.local = local;
    if (this.last) this.draw(this.last);
  }

  /** Redraws from a snapshot. */
  draw(snapshot: GameSnapshot): void {
    this.last = snapshot;
    const ctx = this.ctx;
    if (!ctx || !this.grid) return;
    if (this.gate.due()) this.resample(this.grid);
    ctx.clearRect(0, 0, SIZE, SIZE);
    const a = this.proj.toMap(0, 0);
    const b = this.proj.toMap(
      (this.grid.nx - 1) * this.grid.cellSize,
      (this.grid.nz - 1) * this.grid.cellSize,
    );
    ctx.drawImage(this.terrain, a.x, a.y, b.x - a.x, b.y - a.y);
    const dots = minimapDots(withFacing(snapshot, this.local), this.proj);
    for (const d of dots) drawLook(ctx, d);
    for (const d of dots) drawMarker(ctx, d);
    this.drawWind(ctx, snapshot.wind);
  }

  /** Removes listeners and the canvas. */
  dispose(): void {
    this.canvas.removeEventListener('pointerdown', this.onPointer);
    this.canvas.remove();
  }

  private resample(grid: HeightGridLike): void {
    const c = this.terrain.getContext('2d');
    if (!c) return;
    const rgba = silhouetteRgba(sampleHeights(grid, SAMPLES, SAMPLES));
    const image = c.createImageData(SAMPLES, SAMPLES);
    image.data.set(rgba);
    c.putImageData(image, 0, 0);
  }

  private drawWind(ctx: CanvasRenderingContext2D, wind: GameSnapshot['wind']): void {
    const w = windArrow(wind);
    if (w.length <= 0.02) return;
    const cx = SIZE - 18;
    const cy = 18;
    const len = 6 + 10 * w.length;
    ctx.strokeStyle = '#ffe9a8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - w.dx * len, cy - w.dy * len);
    ctx.lineTo(cx + w.dx * len, cy + w.dy * len);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx + w.dx * len, cy + w.dy * len, 2.5, 0, Math.PI * 2);
    ctx.fillStyle = '#ffe9a8';
    ctx.fill();
  }
}
