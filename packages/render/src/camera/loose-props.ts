import type { GameSnapshot } from '@snails/core';

/** Barrels and crates from the snapshot: scenery that is not instanced. */
export function looseProps(
  s: GameSnapshot | null,
): { x: number; y: number; z: number; r: number }[] {
  const list = [...(s?.objects ?? []), ...(s?.crates ?? [])];
  return list.map((o) => ({ ...o.position, r: 0.6 }));
}
