/** A snail's label stack: team pip, health bar with number and drain, and the name plate. */
import * as THREE from 'three';
import {
  BAR_WIDTH,
  PIP_SHAPE_COUNT,
  barColourFor,
  type LabelAssets,
  type LabelTextureFactory,
} from './label-assets.js';

/** Name plate sprite size (m) at plate scale 1. */
export const PLATE_W = 2.8;
export const PLATE_H = 0.7;
/** Half height of the bar stack incl. halo and pip (m at label scale 1). */
export const LABEL_BAR_HALF_H = 0.3;
/** Height (m) above the sole where the bar stack starts. */
const LABEL_BASE_Y = 2.28;
/** Seconds the white chunk waits before draining. */
export const DRAIN_DELAY = 0.45;
/** Drain speed, fraction of the bar per second. */
export const DRAIN_RATE = 0.55;

/** Plate scale for a label scale: sub-linear below 1 so close-up plates do not dominate the frame. */
export function plateScaleFor(factor: number): number {
  return factor < 1 ? Math.pow(factor, 1.6) : factor;
}

const overlayMat = (): THREE.MeshBasicMaterial =>
  new THREE.MeshBasicMaterial({ depthTest: false, transparent: true, toneMapped: false });

function quad(g: THREE.BufferGeometry, m: THREE.Material, order: number): THREE.Mesh {
  const mesh = new THREE.Mesh(g, m);
  mesh.renderOrder = order;
  return mesh;
}

/** The labels of one snail. */
export class LabelStack {
  readonly barGroup = new THREE.Group();
  readonly barFill: THREE.Mesh;
  readonly barChunk: THREE.Mesh;
  readonly barHalo: THREE.Mesh;
  readonly pip: THREE.Mesh;
  private readonly pipOutline: THREE.Mesh;
  private readonly number: THREE.Mesh;
  readonly nameTag: THREE.Sprite;
  private readonly fillMat = overlayMat();
  private readonly frameMat = overlayMat();
  private readonly pipMat = overlayMat();
  private readonly numberMat = overlayMat();
  private readonly nameMaterial = new THREE.SpriteMaterial({ depthTest: false, toneMapped: false });
  private pipIndex = -1;
  private nameKey = '';
  private texture: THREE.Texture | null = null;
  private numberValue = -1;
  private numberWanted = true;
  private frac = 1;
  private chunk = 1;
  private wait = 0;
  private shake = 0;
  private factor = 1;
  private lift = 0;

  constructor(
    private readonly assets: LabelAssets,
    private readonly factory: LabelTextureFactory,
  ) {
    const a = assets;
    this.barFill = quad(a.barFill, this.fillMat, 1002);
    this.barChunk = quad(a.barFill, a.chunkMat, 1001);
    this.barHalo = quad(a.barHalo, a.haloMat, 998);
    this.barHalo.visible = false;
    const frame = quad(a.barFrame, this.frameMat, 999);
    const track = quad(a.barTrack, a.barTrackMat, 1000);
    // Quads are left-anchored; shift them so the billboard pivot is the bar centre.
    for (const m of [this.barHalo, frame, track, this.barChunk, this.barFill])
      m.position.x = -BAR_WIDTH / 2;
    this.number = quad(a.number, this.numberMat, 1003);
    this.number.visible = false;
    this.pip = quad(a.pips[0]!, this.pipMat, 1004);
    this.pipOutline = quad(a.pips[0]!, a.pipMat, 1003);
    this.pip.position.x = this.pipOutline.position.x = -BAR_WIDTH / 2 - 0.36;
    this.pipOutline.scale.setScalar(1.34);
    this.barGroup.add(
      this.barHalo,
      frame,
      track,
      this.barChunk,
      this.barFill,
      this.number,
      this.pipOutline,
      this.pip,
    );
    this.nameTag = new THREE.Sprite(this.nameMaterial);
    this.nameTag.renderOrder = 1005;
    this.setScale(1);
  }

  /** Scales by `factor` and re-stacks the plate above the bar. */
  setScale(factor: number): void {
    this.factor = factor;
    this.barGroup.scale.setScalar(factor);
    this.barGroup.position.y = LABEL_BASE_Y + 0.1 * factor + this.lift;
    const plate = plateScaleFor(factor);
    this.nameTag.scale.set(PLATE_W * plate, PLATE_H * plate, 1);
    this.nameTag.position.y =
      this.barGroup.position.y + (LABEL_BAR_HALF_H + 0.05) * factor + (PLATE_H / 2) * plate;
  }

  /** Lifts the whole stack by `metres` (declutter). */
  setLift(metres: number): void {
    this.lift = Math.max(0, metres);
    this.setScale(this.factor);
  }

  get scale(): number {
    return this.factor;
  }

  get liftMetres(): number {
    return this.lift;
  }

  /** Applies health, team colour and name. */
  set(
    health: number,
    maxHealth: number,
    colour: number,
    teamIndex: number,
    name: string,
    active: boolean,
  ): void {
    const frac = maxHealth > 0 ? Math.min(1, Math.max(0, health / maxHealth)) : 0;
    if (frac < this.frac - 1e-4) {
      this.wait = DRAIN_DELAY;
      this.shake = 1;
    }
    this.frac = frac;
    if (frac >= this.chunk) this.chunk = frac;
    this.barFill.scale.x = Math.max(frac, 1e-4);
    this.barFill.visible = frac > 0;
    this.fillMat.color.setHex(barColourFor(frac));
    this.frameMat.color.setHex(colour);
    this.pipMat.color.setHex(colour);
    this.barHalo.visible = active;
    const shape = ((teamIndex % PIP_SHAPE_COUNT) + PIP_SHAPE_COUNT) % PIP_SHAPE_COUNT;
    if (shape !== this.pipIndex) {
      this.pipIndex = shape;
      this.pip.geometry = this.assets.pips[shape]!;
      this.pipOutline.geometry = this.assets.pips[shape]!;
    }
    this.setName(name, colour);
    this.setNumber(Math.ceil(Math.max(0, health)));
    this.update(0);
  }

  /** Advances the draining chunk and the hit shake. */
  update(dt: number): void {
    this.wait = Math.max(0, this.wait - dt);
    if (this.wait === 0) this.chunk = Math.max(this.frac, this.chunk - DRAIN_RATE * dt);
    this.barChunk.scale.x = Math.max(this.chunk, 1e-4);
    this.barChunk.visible = this.chunk > this.frac + 1e-4;
    this.shake *= Math.exp(-7 * dt);
    this.barGroup.position.x = Math.sin(this.shake * 40) * this.shake * 0.08;
  }

  /** Hides the number on labels too small to read. */
  setNumberShown(on: boolean): void {
    this.numberWanted = on;
    this.number.visible = on && this.numberMat.map !== null;
  }

  /** Fraction shown by the white chunk (for tests). */
  get chunkFraction(): number {
    return this.chunk;
  }

  private setName(name: string, colour: number): void {
    const key = `${colour}|${name}`;
    if (key === this.nameKey) return;
    this.nameKey = key;
    this.texture?.dispose();
    this.texture = this.factory(name, colour);
    this.nameMaterial.map = this.texture;
    this.nameMaterial.needsUpdate = true;
  }

  private setNumber(value: number): void {
    if (value === this.numberValue) return;
    this.numberValue = value;
    const tex = this.assets.numberTexture(value);
    this.numberMat.map = tex;
    this.number.visible = this.numberWanted && tex !== null;
    this.numberMat.needsUpdate = true;
  }

  dispose(): void {
    for (const m of [this.nameMaterial, this.fillMat, this.frameMat, this.pipMat]) m.dispose();
    this.numberMat.dispose();
    this.texture?.dispose();
    this.texture = null;
  }
}
