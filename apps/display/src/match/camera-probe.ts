import type { GameSnapshot } from '@snails/core';
import type { MatchRenderer } from '@snails/render';

/**
 * Exposes `window.__snailsCamera()` for visual checks: the active shot, the active snail's
 * height as a share of the frame, whether rock hides it, and the eye position.
 */
export function mountCameraProbe(renderer: MatchRenderer, latest: () => GameSnapshot | null): void {
  const read = (): unknown => {
    const rig = renderer.cameraRig;
    const s = latest();
    const id = s?.turn.activeSnailId;
    const snail = s?.teams.flatMap((t) => t.snails).find((n) => n.id === id);
    if (!rig || !snail) return null;
    const cam = rig.camera;
    const { x, y, z } = snail.position;
    const at = (dy: number): { y: number; z: number; x: number } =>
      cam.position
        .clone()
        .set(x, y + dy, z)
        .project(cam);
    const top = at(0.75);
    const foot = at(-0.35);
    const grid = renderer.terrainReplica?.grid;
    let hidden = false;
    for (let k = 0; grid && k < 0.85; k += 0.04) {
      const p = cam.position.clone().lerp(cam.position.clone().set(x, y + 0.5, z), k);
      if (grid.sampleLinear(p) < 0) hidden = true;
    }
    const inFrame = top.z < 1 && Math.abs(top.x) < 1 && foot.y > -1 && top.y < 1;
    return {
      shot: rig.shotName,
      pct: inFrame ? Math.round(Math.abs(top.y - foot.y) * 50) : 0,
      hidden,
      eye: cam.position.toArray().map((v) => Math.round(v * 10) / 10),
    };
  };
  (window as unknown as { __snailsCamera: unknown }).__snailsCamera = read;
}
