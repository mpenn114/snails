import type { GameSnapshot, Vec3 } from '../state/types.js';
import type { SdfGrid } from '../terrain/sdf-grid.js';
import type { WeaponDefinition } from '../content/types.js';
import { predictHits, predictShot } from './predict-shot.js';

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
  /** Horizontal distance from the impact to the nearest living enemy; null when none is left. */
  nearest: number | null;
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
  const { x, z } = shot.impact;
  const gaps = snapshot.teams
    .filter((t) => t !== team)
    .flatMap((t) => t.snails.filter((s) => s.alive))
    .map((s) => Math.hypot(s.position.x - x, s.position.z - z));
  return { impact: shot.impact, range, hits, nearest: gaps.length ? Math.min(...gaps) : null };
}
