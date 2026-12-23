import type * as THREE from 'three';

/**
 * The costs that can change mid-turn: none of them needs a shader to be compiled or a buffer
 * other than the screen-sized ones to be rebuilt.
 */
export interface RenderBudget {
  /** Multiplier on the tier's pixel ratio. */
  resolution: number;
  /** The shadow map is redrawn every this many frames. */
  shadowEvery: number;
  /** Whether ambient occlusion runs (where the tier has it). */
  ao: boolean;
  /** Share of the grass tufts drawn. */
  grass: number;
  /** Frame cap in fps. */
  fpsCap: number;
}

const rung = (
  resolution: number,
  shadowEvery: number,
  ao: boolean,
  grass: number,
): RenderBudget => ({
  resolution,
  shadowEvery,
  ao,
  grass,
  fpsCap: 60,
});

/** The TV's ladder: resolution goes first, then shadows, ambient occlusion and grass. */
export const BUDGET_LADDER: readonly RenderBudget[] = [
  rung(1, 1, true, 1),
  rung(0.85, 1, true, 1),
  rung(0.72, 1, true, 1),
  rung(0.72, 3, true, 1),
  rung(0.66, 3, false, 1),
  rung(0.6, 3, false, 0.6),
  rung(0.6, 6, false, 0.3),
];

/** Draws only `share` of every instanced mesh marked `userData.thinnable`. */
export function thinInstances(root: THREE.Object3D, share: number): void {
  root.traverse((o) => {
    const mesh = o as THREE.InstancedMesh;
    if (!mesh.userData['thinnable']) return;
    const full = (mesh.userData['fullCount'] ??= mesh.count) as number;
    mesh.count = Math.ceil(full * share);
  });
}
