import * as THREE from 'three';

/** A point in the world. */
interface Point {
  x: number;
  y: number;
  z: number;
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
  const dots = new THREE.LineDashedMaterial({
    color: 0xfff6e4,
    transparent: true,
    opacity: 0.55,
    dashSize: 0.5,
    gapSize: 0.45,
    depthTest: false,
  });
  const ringMaterial = new THREE.MeshBasicMaterial({
    color: 0xffd23e,
    transparent: true,
    opacity: 0.6,
    depthTest: false,
    side: THREE.DoubleSide,
  });
  const ringGeometry = new THREE.RingGeometry(0.55, 0.85, 28).rotateX(-Math.PI / 2);
  let line: THREE.Line | null = null;
  const ring = new THREE.Mesh(ringGeometry, ringMaterial);
  ring.visible = false;
  group.add(ring);
  const clear = (): void => {
    line?.geometry.dispose();
    line?.removeFromParent();
    line = null;
    ring.visible = false;
  };
  return {
    group,
    set(shot) {
      clear();
      if (!shot) return;
      const geometry = new THREE.BufferGeometry().setFromPoints(
        shot.points.map((p) => new THREE.Vector3(p.x, p.y, p.z)),
      );
      line = new THREE.Line(geometry, dots);
      line.computeLineDistances();
      line.renderOrder = 5;
      group.add(line);
      if (shot.landed) {
        ring.position.set(shot.landed.x, shot.landed.y + 0.1, shot.landed.z);
        ring.visible = true;
      }
    },
    dispose() {
      clear();
      dots.dispose();
      ringMaterial.dispose();
      ringGeometry.dispose();
      group.removeFromParent();
    },
  };
}
