import * as THREE from 'three';
import { createToonMaterial } from '../style/materials.js';
import { debrisScale } from './blast-params.js';
import type { ChunkPhysics } from './chunk-pool.js';
import { InstancedChunks } from './instanced-chunks.js';

/** The kinds of solid debris an explosion can throw. */
export type DebrisKind = 'clod' | 'crystal' | 'blob' | 'splat' | 'beetle' | 'paper';

const PHYSICS: Record<DebrisKind, ChunkPhysics> = {
  clod: { gravity: 15, drag: 0.15, restitution: 0.42 },
  crystal: { gravity: 14, drag: 0.2, restitution: 0.5 },
  blob: { gravity: 13, drag: 0.3, restitution: 0.02 },
  splat: { gravity: 0, drag: 0, restitution: 0 },
  beetle: { gravity: 6, drag: 0.6, restitution: 0.7 },
  paper: { gravity: 2.2, drag: 1.6, restitution: 0.05 },
};

const CAPS: Record<DebrisKind, number> = {
  clod: 96,
  crystal: 48,
  blob: 48,
  splat: 32,
  beetle: 32,
  paper: 40,
};

/** Splats spread out quickly, then soak away. */
function splatScale(t: number): number {
  return Math.min(1, 0.4 + t * 9) * Math.min(1, (1 - t) * 4);
}

/** Lumps a sphere so it reads as a torn clod of earth. */
function lumpy(detail: number, amount: number, sy = 1): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const k = 1 + amount * Math.sin(x * 9.1 + y * 5.3) * Math.cos(z * 7.7 - x * 3.1);
    p.setXYZ(i, x * k, y * k * sy, z * k);
  }
  g.computeVertexNormals();
  return g;
}

/** A round beetle: domed back and a small head. */
function beetleGeometry(): THREE.BufferGeometry {
  const body = new THREE.IcosahedronGeometry(1, 1).scale(0.8, 0.55, 1.1);
  const head = new THREE.IcosahedronGeometry(0.45, 0).translate(0, -0.05, 1.2);
  const a = body.getAttribute('position').array;
  const b = head.getAttribute('position').array;
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array(a.length + b.length);
  pos.set(a, 0);
  pos.set(b, a.length);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.computeVertexNormals();
  body.dispose();
  head.dispose();
  return g;
}

function geometryFor(kind: DebrisKind): THREE.BufferGeometry {
  if (kind === 'clod') return lumpy(0, 0.35, 0.75);
  if (kind === 'crystal') return new THREE.OctahedronGeometry(1, 0).scale(0.55, 1.7, 0.55);
  if (kind === 'blob') return lumpy(1, 0.12, 0.85);
  if (kind === 'splat') return lumpy(2, 0.3, 0.07);
  if (kind === 'beetle') return beetleGeometry();
  return new THREE.BoxGeometry(1.7, 0.08, 1.2);
}

/** One instanced pool per debris kind; idle pools are hidden and cost no draw call. */
export class DebrisKit {
  private readonly pools = new Map<DebrisKind, InstancedChunks>();
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly solid = createToonMaterial({ color: 0xffffff, flat: true });
  private readonly glossy = createToonMaterial({ color: 0xffffff, flat: true });

  /** Creates the pools, sized by the tier multiplier `quality`. */
  constructor(quality: number) {
    this.glossy.emissive.setHex(0x334455);
    for (const kind of Object.keys(CAPS) as DebrisKind[]) {
      const g = geometryFor(kind);
      this.geometries.push(g);
      const cap = Math.max(6, Math.floor(CAPS[kind] * quality));
      const mat = kind === 'crystal' ? this.glossy : this.solid;
      const pool = new InstancedChunks(g, mat, cap, PHYSICS[kind], {
        scale: kind === 'splat' ? splatScale : debrisScale,
      });
      pool.mesh.name = `debris-${kind}`;
      pool.mesh.visible = false;
      this.pools.set(kind, pool);
    }
  }

  /** The meshes to add to the scene. */
  get meshes(): THREE.Object3D[] {
    return [...this.pools.values()].map((p) => p.mesh);
  }

  /** Number of live pieces. */
  get live(): number {
    let n = 0;
    for (const p of this.pools.values()) n += p.live;
    return n;
  }

  /** The pool of one kind. */
  pool(kind: DebrisKind): InstancedChunks {
    return this.pools.get(kind) as InstancedChunks;
  }

  /** Steps every pool that has something in it. */
  advance(dt: number): void {
    for (const p of this.pools.values()) {
      const live = p.live > 0;
      if (live || p.mesh.visible) p.advance(dt);
      p.mesh.visible = live && p.live > 0;
    }
  }

  /** Frees GPU resources. */
  dispose(): void {
    for (const p of this.pools.values()) p.dispose();
    for (const g of this.geometries) g.dispose();
    this.solid.dispose();
    this.glossy.dispose();
  }
}
