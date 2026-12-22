/** The active-snail marker: a glowing team-coloured ground ring and a bouncing arrow. */
import * as THREE from 'three';
import type { SurfaceSampler } from './seating.js';

const SIZE = 128;

/** Alpha of the ring at polar position (r in 0..1, angle a): soft glow plus rotating dashes. */
export function markerAlpha(r: number, a: number): number {
  const band = Math.max(0, 1 - Math.abs(r - 0.78) / 0.07);
  const glow = Math.max(0, 1 - Math.abs(r - 0.76) / 0.23) ** 2;
  const dash = Math.sin(a * 8) > -0.35 ? 1 : 0.25;
  return Math.min(1, band * band * (3 - 2 * band) * dash + glow * 0.55);
}

function ringTexture(): THREE.DataTexture {
  const data = new Uint8Array(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const dx = ((x + 0.5) / SIZE) * 2 - 1;
      const dy = ((y + 0.5) / SIZE) * 2 - 1;
      const alpha = markerAlpha(Math.hypot(dx, dy), Math.atan2(dy, dx));
      data.set([255, 255, 255, Math.round(alpha * 255)], (y * SIZE + x) * 4);
    }
  const t = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

function arrowShape(k: number): THREE.ShapeGeometry {
  const s = new THREE.Shape();
  const pts: [number, number][] = [
    [0, -0.26],
    [0.25, 0.04],
    [0.11, 0.04],
    [0.11, 0.24],
    [-0.11, 0.24],
    [-0.11, 0.04],
    [-0.25, 0.04],
  ];
  pts.forEach(([x, y], i) => (i ? s.lineTo(x * k, y * k) : s.moveTo(x * k, y * k)));
  return new THREE.ShapeGeometry(s);
}

/** Shared geometry and texture of the markers. */
export class MarkerAssets {
  readonly arrow = arrowShape(1);
  readonly arrowEdge = arrowShape(1.32).translate(0, 0.004, -0.001);
  readonly texture = ringTexture();

  dispose(): void {
    for (const g of [this.arrow, this.arrowEdge]) g.dispose();
    this.texture.dispose();
  }
}

/** Half size (m) of the ring decal. */
const RING_HALF = 1.8;

/** A grid under the snail, fine enough to drape over bumps. */
function ringGrid(): THREE.BufferGeometry {
  return new THREE.PlaneGeometry(RING_HALF * 2, RING_HALF * 2, 14, 14)
    .rotateX(-Math.PI / 2)
    .translate(0, 0.08, 0);
}

/** One snail's marker. `ring` sits in the (untilted) snail group, `arrow` with the labels. */
export class ActiveMarker {
  readonly ring: THREE.Mesh;
  readonly arrow = new THREE.Group();
  private readonly ringMat: THREE.MeshBasicMaterial;
  private readonly arrowMat = new THREE.MeshBasicMaterial({
    depthTest: false,
    transparent: true,
    toneMapped: false,
  });
  private readonly edgeMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    depthTest: false,
    transparent: true,
    toneMapped: false,
  });
  private t = 0;
  private readonly map: THREE.Texture;
  private since = 1;
  private readonly at = new THREE.Vector3(Infinity, 0, 0);

  constructor(assets: MarkerAssets) {
    this.map = assets.texture.clone();
    this.map.center.set(0.5, 0.5);
    this.map.needsUpdate = true;
    this.ringMat = new THREE.MeshBasicMaterial({
      map: this.map,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      polygonOffset: true,
      polygonOffsetFactor: -8,
      polygonOffsetUnits: -8,
    });
    this.ring = new THREE.Mesh(ringGrid(), this.ringMat);
    this.ring.renderOrder = 2;
    this.ring.visible = false;
    const edge = new THREE.Mesh(assets.arrowEdge, this.edgeMat);
    const fill = new THREE.Mesh(assets.arrow, this.arrowMat);
    edge.renderOrder = 1006;
    fill.renderOrder = 1007;
    this.arrow.add(edge, fill);
    this.arrow.visible = false;
  }

  /** Shows or hides the marker in the team colour. */
  set(on: boolean, colour: number): void {
    this.ring.visible = this.arrow.visible = on;
    this.ringMat.color.setHex(colour);
    this.arrowMat.color.setHex(colour);
  }

  /** Lays the ring over the terrain around `p` (again after moving, or now and then). */
  drape(dt: number, surface: SurfaceSampler | null, p: { x: number; y: number; z: number }): void {
    if (!this.ring.visible) return;
    this.since += dt;
    if (this.since < 0.3 && this.at.distanceToSquared(p as THREE.Vector3) < 0.0016) return;
    this.since = 0;
    this.at.set(p.x, p.y, p.z);
    const pos = this.ring.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const y = surface?.(p.x + pos.getX(i), p.y, p.z + pos.getZ(i)) ?? p.y;
      pos.setY(i, Math.max(-0.8, Math.min(0.8, y - p.y)) + 0.08);
    }
    pos.needsUpdate = true;
    this.ring.geometry.computeBoundingSphere();
  }

  /** Spins and pulses; `calm` (reduced motion) keeps it still. `baseY` is where the arrow rests. */
  update(dt: number, baseY: number, calm: boolean): void {
    if (!calm) this.t += dt;
    this.map.rotation = this.t * 0.9;
    const pulse = Math.sin(this.t * 3.4);
    this.ringMat.opacity = 0.88 + 0.12 * pulse;
    this.arrow.position.y = baseY + Math.abs(Math.sin(this.t * 4)) * 0.2;
    const s = 1 + 0.08 * Math.max(0, -Math.cos(this.t * 8));
    this.arrow.scale.set(s, 2 - s, 1);
  }

  dispose(): void {
    this.ring.geometry.dispose();
    this.map.dispose();
    this.ringMat.dispose();
    this.arrowMat.dispose();
    this.edgeMat.dispose();
  }
}
