import * as THREE from 'three';

/** A point in the world. */
interface Point {
  x: number;
  y: number;
  z: number;
}

/** Metres between the dots of the arc, and each dot's radius. */
const DOT_SPACING = 1.1;
const DOT_RADIUS = 0.16;

/** Points every `spacing` metres along a polyline, ends included. */
export function spacedPoints(path: readonly Point[], spacing: number): Point[] {
  const out: Point[] = path.length ? [path[0] as Point] : [];
  let carried = 0;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1] as Point;
    const b = path[i] as Point;
    const length = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    for (let d = spacing - carried; d <= length; d += spacing) {
      const t = d / length;
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t });
    }
    carried = (carried + length) % spacing;
  }
  return out;
}

/** A faint dotted arc of an earlier shot with a ring where it came down. */
export interface GhostShot {
  readonly group: THREE.Group;
  /** Shows the path (and landing ring), or nothing for null. */
  set(shot: { points: readonly Point[]; landed: Point | null } | null): void;
  dispose(): void;
}

/** Creates the (initially empty) ghost of a shot; add `group` as a renderer layer. */
export function createGhostShot(): GhostShot {
  const group = new THREE.Group();
  const overlay = { transparent: true, depthTest: false } as const;
  const dotMaterial = new THREE.MeshBasicMaterial({ color: 0xfff6e4, opacity: 0.6, ...overlay });
  const ringMaterial = new THREE.MeshBasicMaterial({
    color: 0xffd23e,
    opacity: 0.75,
    side: THREE.DoubleSide,
    ...overlay,
  });
  const dotGeometry = new THREE.SphereGeometry(DOT_RADIUS, 8, 6);
  const ringGeometry = new THREE.RingGeometry(0.55, 0.85, 28).rotateX(-Math.PI / 2);
  let dots: THREE.InstancedMesh | null = null;
  const ring = new THREE.Mesh(ringGeometry, ringMaterial);
  ring.visible = false;
  group.add(ring);
  const clear = (): void => {
    dots?.removeFromParent();
    dots?.dispose();
    dots = null;
    ring.visible = false;
  };
  return {
    group,
    set(shot) {
      clear();
      if (!shot) return;
      const at = spacedPoints(shot.points, DOT_SPACING);
      dots = new THREE.InstancedMesh(dotGeometry, dotMaterial, at.length);
      const m = new THREE.Matrix4();
      at.forEach((p, i) => dots?.setMatrixAt(i, m.makeTranslation(p.x, p.y, p.z)));
      dots.frustumCulled = false;
      dots.renderOrder = 5;
      group.add(dots);
      if (shot.landed) {
        ring.position.set(shot.landed.x, shot.landed.y + 0.1, shot.landed.z);
        ring.visible = true;
      }
    },
    dispose() {
      clear();
      for (const x of [dotMaterial, ringMaterial, dotGeometry, ringGeometry]) x.dispose();
      group.removeFromParent();
    },
  };
}
