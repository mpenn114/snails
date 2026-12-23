import { predictHits, predictShot } from '@snails/core';
import type { GameSnapshot, SdfGrid, Vec3, WeaponDefinition } from '@snails/core';

/** A snail named on the landing read-out. */
export interface LandingSnail {
  id: string;
  name: string;
  damage: number;
  /** Belongs to the shooter's team. */
  friend: boolean;
}

/** Where the current aim comes down and who it would hurt. */
export interface Landing {
  impact: Vec3;
  /** Horizontal distance from the shooter (metres). */
  range: number;
  hits: LandingSnail[];
}

/** Works out the landing of one aim against the latest snapshot and the local terrain. */
export function computeLanding(
  snapshot: GameSnapshot,
  grid: SdfGrid,
  weapon: WeaponDefinition,
  aim: { angle: number; power: number; facing?: number },
): Landing | null {
  const id = snapshot.turn.activeSnailId;
  const team = snapshot.teams.find((t) => t.snails.some((s) => s.id === id));
  const snail = team?.snails.find((s) => s.id === id);
  if (!snail || !team) return null;
  const shot = predictShot(
    { terrain: grid, state: snapshot, wind: snapshot.wind },
    {
      snailId: snail.id,
      position: snail.position,
      facing: aim.facing ?? snail.facing,
      aim,
      weapon,
    },
  );
  if (!shot.impact) return null;
  const all = snapshot.teams.flatMap((t) => t.snails);
  const hits = predictHits(weapon, shot.impact, all, snail.id).map((h) => ({
    id: h.snailId,
    damage: h.damage,
    name: all.find((s) => s.id === h.snailId)?.name ?? '',
    friend: team.snails.some((s) => s.id === h.snailId),
  }));
  const range = Math.hypot(shot.impact.x - snail.position.x, shot.impact.z - snail.position.z);
  return { impact: shot.impact, range, hits };
}
