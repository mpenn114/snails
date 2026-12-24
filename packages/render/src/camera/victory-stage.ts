import type { FacingOverride } from '../facing-override.js';
import type { PropLayer } from '../props/prop-layer.js';
import type { SnailLayer } from '../snail-layer.js';
import type { CameraRig } from './camera-rig.js';

/** Scenery and empty shells this close to the winner, or to its sight line, are cleared (m). */
const CLEAR = 2.5;

interface Spot {
  x: number;
  z: number;
}

/** True within {@link CLEAR} of the line from the camera through the winner and on behind it. */
export function onStage(p: Spot, eye: Spot, hero: Spot): boolean {
  const dx = hero.x - eye.x;
  const dz = hero.z - eye.z;
  const t = ((p.x - eye.x) * dx + (p.z - eye.z) * dz) / Math.max(dx * dx + dz * dz, 1e-6);
  const s = Math.min(1.8, Math.max(0.3, t));
  return Math.hypot(p.x - eye.x - dx * s, p.z - eye.z - dz * s) < CLEAR;
}

/** Dresses the victory shot: no name tags, and nothing in front of or right behind the winner. */
export class VictoryStage {
  /** `winners` are the living winners' ids, hero first. */
  constructor(
    private readonly winners: readonly string[],
    private readonly turn: FacingOverride,
  ) {}

  /** Per frame; does nothing unless the victory shot is on screen. */
  update(rig: CameraRig, snails: SnailLayer | null, props: PropLayer | null): void {
    const shot = rig.director?.portrait;
    if (rig.shotName !== 'victory' || !shot) return;
    this.turn.set({ snailId: shot.snailId, facing: shot.facing });
    snails?.unlabel();
    const at = snails?.get(shot.snailId)?.group.position;
    if (!at) return;
    const eye = rig.camera.position;
    const inShot = (p: Spot): boolean => onStage(p, eye, at);
    props?.clear(inShot);
    snails?.clearShells(inShot, this.winners);
  }

  /** Lets the winner turn as the server says again. */
  end(): null {
    this.turn.set(null);
    return null;
  }
}
