import * as THREE from 'three';

/** The see-through look of a snail standing in front of the player's own eyes. */
const GHOST = new THREE.MeshBasicMaterial({
  color: 0xfff6e0,
  transparent: true,
  opacity: 0.16,
  depthWrite: false,
});

/** Swaps every mesh under `root` to the see-through look, or back. */
export function setGhost(root: THREE.Object3D, on: boolean): void {
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const mesh = o as THREE.Mesh;
    const solid = mesh.userData.solid as THREE.Material | THREE.Material[] | undefined;
    if (on && !solid) {
      mesh.userData.solid = mesh.material;
      mesh.material = GHOST;
    } else if (!on && solid) {
      mesh.material = solid;
      delete mesh.userData.solid;
    }
  });
}

/** Gives `mesh` a new solid material; a see-through mesh shows it once it is solid again. */
export function setSolidMaterial(mesh: THREE.Mesh, material: THREE.Material): void {
  if (mesh.userData.solid) mesh.userData.solid = material;
  else mesh.material = material;
}
