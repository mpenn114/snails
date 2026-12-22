import * as THREE from 'three';
import type { HillState, Team } from '@snails/core';
import type { FrameUpdater } from '../render-loop.js';

/** Height of the glowing column in metres. */
const COLUMN_HEIGHT = 9;
/** Ground ring lift above the zone centre (avoids z-fighting with terrain). */
const RING_LIFT = 0.25;
/** Colour of an unheld or contested zone. */
const NEUTRAL = '#ffd23f';
/** Seconds-scale pulse of the column opacity. */
const PULSE_RATE = 2;

/**
 * Draws the King of the Hill "Dewdrop Zone": a translucent column and a ground ring in palette
 * colours at `snapshot.hill`. Hidden when the snapshot has no zone. Pure view of the snapshot.
 */
export class HillLayer {
  /** Attach this to `roots.effects`. */
  readonly group = new THREE.Group();
  /** Loop-compatible updater: syncs from the render state each frame. */
  readonly updater: FrameUpdater;
  private readonly column: THREE.Mesh;
  private readonly ring: THREE.Mesh;
  private readonly pole: THREE.Mesh;
  private readonly flag: THREE.Mesh;
  private readonly geometry: THREE.BufferGeometry[];
  private readonly materials: THREE.MeshBasicMaterial[];
  private clock = 0;

  /** Creates a hidden layer. */
  constructor() {
    this.group.name = 'hill';
    this.group.visible = false;
    const glow = (opacity: number): THREE.MeshBasicMaterial =>
      new THREE.MeshBasicMaterial({
        color: NEUTRAL,
        transparent: true,
        opacity,
        depthWrite: false,
        side: THREE.DoubleSide,
        fog: false,
      });
    // Column, ground ring, pole, flag: all tinted with the holder's colour.
    this.materials = [glow(0.2), glow(0.95), glow(1), glow(1)];
    const colGeo = new THREE.CylinderGeometry(0.55, 1, 1, 32, 1, true).translate(0, 0.5, 0);
    const ringGeo = new THREE.TorusGeometry(1, 0.07, 8, 48).rotateX(Math.PI / 2);
    const poleGeo = new THREE.CylinderGeometry(0.07, 0.07, 1, 6).translate(0, 0.5, 0);
    const flagGeo = new THREE.PlaneGeometry(1.6, 0.9).translate(0.8, 0, 0);
    this.geometry = [colGeo, ringGeo, poleGeo, flagGeo];
    const mesh = (i: number): THREE.Mesh => new THREE.Mesh(this.geometry[i], this.materials[i]);
    const [col, ring, pole, flag] = [mesh(0), mesh(1), mesh(2), mesh(3)];
    [this.column, this.ring, this.pole, this.flag] = [col, ring, pole, flag];
    this.group.add(col, ring, pole, flag);
    this.updater = (dt, state) => {
      this.clock += dt;
      this.sync(state?.snapshot.hill, state?.snapshot.teams);
    };
  }

  /** Whether the zone is currently shown. */
  get visible(): boolean {
    return this.group.visible;
  }

  /** Places the zone (or hides it when `hill` is undefined), tinted for a sole occupant. */
  sync(hill: HillState | undefined, teams: readonly Team[] = []): void {
    this.group.visible = hill !== undefined;
    if (!hill) return;
    const { x, y, z } = hill.position;
    this.column.position.set(x, y, z);
    this.column.scale.set(hill.radius, COLUMN_HEIGHT, hill.radius);
    this.ring.position.set(x, y + RING_LIFT, z);
    this.ring.scale.set(hill.radius, 1, hill.radius);
    this.materials[0]!.opacity = 0.2 + 0.08 * Math.sin(this.clock * PULSE_RATE);
    this.pole.position.set(x, y, z);
    this.pole.scale.set(1, 4.5, 1);
    this.flag.position.set(x, y + 4, z);
    this.flag.rotation.y = Math.sin(this.clock * PULSE_RATE) * 0.4;
    const inside = teams.filter((t) =>
      t.snails.some(
        (n) => n.alive && Math.hypot(n.position.x - x, n.position.z - z) <= hill.radius,
      ),
    );
    const colour = inside.length === 1 ? inside[0]!.colour : NEUTRAL;
    for (const m of this.materials) m.color.set(colour);
  }

  /** Frees geometry and materials. */
  dispose(): void {
    for (const g of this.geometry) g.dispose();
    for (const m of this.materials) m.dispose();
    this.group.removeFromParent();
  }
}
