/** Camera distance (m) from a snail's middle below which its model would fill the view. */
export const CROWDING_DISTANCE = 1.8;

/** A position in the scene. */
interface Point {
  x: number;
  y: number;
  z: number;
}

/** The slice of the snail layer used here. */
export interface SnailLookup {
  get(id: string): { group: { position: Point; visible: boolean } } | undefined;
}

/**
 * Hides the active snail while the camera is squeezed into it (a tunnel with no room to move
 * out), and shows it again once there is room. Only snails this function hid are restored.
 */
export function hideCrowdingSnail(
  snails: SnailLookup,
  camera: Point,
  activeSnailId: string | null,
): void {
  const mesh = activeSnailId ? snails.get(activeSnailId) : undefined;
  if (!mesh) return;
  const p = mesh.group.position;
  const near = Math.hypot(camera.x - p.x, camera.y - p.y - 0.6, camera.z - p.z) < CROWDING_DISTANCE;
  if (near && mesh.group.visible) {
    mesh.group.visible = false;
    hidden.add(mesh.group);
  } else if (!near && hidden.delete(mesh.group)) {
    mesh.group.visible = true;
  }
}

const hidden = new WeakSet<object>();
