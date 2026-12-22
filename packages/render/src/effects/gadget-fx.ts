import * as THREE from 'three';
import type { SimEvent, Vec3 } from '@snails/core';
import type { FrameUpdater } from '../render-loop.js';

const LEAF_COLOURS = [0x7fd04a, 0x4f9a2e, 0xb8f07a, 0x8a5a2b] as const;
const LEAVES = 36;
const RINGS = 3;

interface Burst {
  group: THREE.Group;
  age: number;
  life: number;
  draw: (age01: number, dt: number) => void;
}

/**
 * One-off flourishes for gadget events: a flurry of leaves where a Lettuce Wall grows, and
 * contracting rings where a Dew Whirl sucks snails in. Cheap (shared geometry, unlit).
 */
export class GadgetFx {
  /** Attach this to `roots.effects`. */
  readonly group = new THREE.Group();
  /** Loop-compatible updater. */
  readonly updater: FrameUpdater = (dt) => this.advance(dt);
  private readonly bursts: Burst[] = [];
  private readonly leafGeo = new THREE.PlaneGeometry(0.28, 0.18);
  private readonly ringGeo = new THREE.TorusGeometry(1, 0.05, 4, 32).rotateX(Math.PI / 2);
  private readonly leafMats = LEAF_COLOURS.map(
    (color) => new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }),
  );
  private readonly ringMat = new THREE.MeshBasicMaterial({
    color: 0xbfeaff,
    transparent: true,
    opacity: 0.8,
    depthWrite: false,
  });

  /** Number of flourishes still playing. */
  get size(): number {
    return this.bursts.length;
  }

  /** Spawns flourishes for the events that have one. */
  handleEvents(events: readonly SimEvent[]): void {
    for (const e of events) {
      if (e.type === 'terrainFilled') this.leaves(e.centre, e.axis, e.width, e.height);
      else if (e.type === 'snailsPulled') this.whirl(e.position, e.radius);
    }
  }

  private leaves(at: Vec3, axis: { x: number; z: number }, width: number, height: number): void {
    const group = new THREE.Group();
    const parts = Array.from({ length: LEAVES }, (_, i) => {
      const u = (i / (LEAVES - 1) - 0.5) * width;
      const leaf = new THREE.Mesh(this.leafGeo, this.leafMats[i % this.leafMats.length]);
      leaf.position.set(at.x + axis.x * u, at.y + ((i * 0.37) % 1) * height, at.z + axis.z * u);
      const a = i * 2.39996;
      const v = new THREE.Vector3(Math.cos(a) * 1.6, 2 + (i % 5) * 0.6, Math.sin(a) * 1.6);
      group.add(leaf);
      return { leaf, v };
    });
    this.add(group, 1.4, (age, dt) => {
      for (const { leaf, v } of parts) {
        v.y -= 6 * dt;
        leaf.position.addScaledVector(v, dt);
        leaf.rotation.x += dt * 6;
        leaf.rotation.y += dt * 4;
        leaf.scale.setScalar(1 - age * age);
      }
    });
  }

  private whirl(at: Vec3, radius: number): void {
    const group = new THREE.Group();
    group.position.set(at.x, at.y, at.z);
    const rings = Array.from({ length: RINGS }, () => new THREE.Mesh(this.ringGeo, this.ringMat));
    group.add(...rings);
    this.add(group, 0.9, (age) => {
      rings.forEach((ring, i) => {
        const t = (age * 1.6 + i / RINGS) % 1;
        ring.scale.setScalar(Math.max(0.05, radius * (1 - t)));
        ring.position.y = t * 1.5;
        ring.visible = age < 0.95;
      });
    });
  }

  private add(group: THREE.Group, life: number, draw: Burst['draw']): void {
    this.group.add(group);
    this.bursts.push({ group, age: 0, life, draw });
    draw(0, 0);
  }

  private advance(dt: number): void {
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i] as Burst;
      b.age += dt;
      if (b.age >= b.life) {
        b.group.removeFromParent();
        this.bursts.splice(i, 1);
      } else b.draw(b.age / b.life, dt);
    }
  }

  /** Removes flourishes and frees shared geometry and materials. */
  dispose(): void {
    this.bursts.length = 0;
    this.leafGeo.dispose();
    this.ringGeo.dispose();
    for (const m of [...this.leafMats, this.ringMat]) m.dispose();
    this.group.removeFromParent();
  }
}
