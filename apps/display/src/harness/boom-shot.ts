import type { GameSnapshot, SimEvent, Vec3 } from '@snails/core';
import type { MatchRenderer } from '@snails/render';

/** Hooks a capture script uses to set off blasts and step time (see `e2e/vfx-sheet.mjs`). */
export interface BoomHooks {
  __boom?: (radius: number, weaponId: string, x: number, z: number) => Promise<Vec3>;
  __advance?: (frames: number, stride?: number) => Promise<void>;
  __look?: (at: Vec3, distance: number) => void;
  /** Splashes into the first open water found walking away from the origin. */
  __splash?: (radius: number) => Vec3;
  /** Crawls the first snail along +x for `steps` steps, to lay a slime trail. */
  __walk?: (steps: number) => Promise<Vec3>;
}

const FRAME_MS = 1000 / 60;

/** Highest solid point under (x, z), or `fallback` over open water. */
function surface(renderer: MatchRenderer, x: number, z: number, fallback: number): number {
  const grid = renderer.terrainReplica?.grid;
  if (!grid) return fallback;
  for (let y = grid.worldSize().y; y > 0; y -= 0.25) if (grid.isSolid({ x, y, z })) return y;
  return fallback;
}

/**
 * Installs `window.__boom` (a synthetic explosion at an offset from `origin`), `__advance` and
 * `__look`. `pose` is the live shot-camera pose, mutated in place.
 */
export function installBoomHooks(
  renderer: MatchRenderer,
  frame: (dtMs: number) => Promise<void>,
  origin: Vec3,
  pose: { eye: Vec3; look: Vec3 },
): void {
  const w = window as unknown as BoomHooks;
  w.__look = (at, distance) => {
    pose.look = { x: at.x, y: at.y + distance * 0.1, z: at.z };
    pose.eye = { x: at.x + distance * 0.4, y: at.y + distance * 0.65, z: at.z + distance * 0.65 };
  };
  w.__splash = (radius) => {
    let x = origin.x;
    const z = origin.z;
    while (surface(renderer, x, z, -1) > 0 && x < origin.x + 80) x += 1;
    x += 3;
    // The splash layer is internal to the renderer; only this capture harness reaches in.
    const { built } = renderer as unknown as {
      built: { splashes: { spawn(s: { x: number; z: number; radius: number }): void } };
    };
    built.splashes.spawn({ x, z, radius });
    return { x, y: 0, z };
  };
  w.__walk = async (steps) => {
    const { buffer } = renderer as unknown as {
      buffer: { getState(): { snapshot: GameSnapshot } | null };
    };
    const snapshot = structuredClone(buffer.getState()!.snapshot);
    const snail = snapshot.teams[0]!.snails[0]!;
    const lift = snail.position.y - surface(renderer, snail.position.x, snail.position.z, 0);
    for (let i = 0; i < steps; i++) {
      const x = snail.position.x + 0.15;
      const y = surface(renderer, x, snail.position.z, snail.position.y) + lift;
      snail.position = { x, y, z: snail.position.z };
      snapshot.tick += 3;
      renderer.pushSnapshot(structuredClone(snapshot));
      await frame(100);
    }
    return snail.position;
  };
  w.__boom = async (radius, weaponId, dx, dz) => {
    const x = origin.x + dx;
    const z = origin.z + dz;
    const position = { x, y: surface(renderer, x, z, origin.y) + 0.1, z };
    const events: SimEvent[] = [{ type: 'explosion', position, radius, weaponId }];
    renderer.handleEvents(events);
    return position;
  };
  // `stride` renders one frame per that many simulated 60 fps frames (software GL is slow).
  w.__advance = async (frames, stride = 1) => {
    for (let i = 0; i < frames; i += stride) await frame(FRAME_MS * Math.min(stride, frames - i));
  };
}
