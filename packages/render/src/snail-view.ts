import { TEAM_COLORS } from './style/palette.js';
import { Color } from 'three';
import type { GameSnapshot } from '@snails/core';
import type { HatId } from './snail/hats/index.js';
import type { TeamResearchView } from './research/shell-look.js';

/** Everything the renderer needs to draw one snail (possibly interpolated). */
export interface SnailView {
  /** True while its tag, bar and turn marker are hidden (the local player is aiming). */
  bare?: boolean;
  /** See-through: it stands in front of the local player's eyes. */
  ghost?: boolean;
  id: string;
  teamId: string;
  /** Team slot (index in the snapshot's team list); selects the shell pattern. */
  teamIndex: number;
  /** Team colour as a hex number (0xRRGGBB). */
  colour: number;
  position: { x: number; y: number; z: number };
  /** Facing about +Y in radians (0 = +X). */
  facing: number;
  health: number;
  maxHealth: number;
  alive: boolean;
  name: string;
  isActive: boolean;
  /** Resting on the ground (absent = grounded). Drives the jump pose. */
  grounded?: boolean;
  /** Active snail in the aim part of its turn (animation lean). */
  aiming?: boolean;
  /** Aim elevation in radians above the facing direction (absent = 0). */
  aimAngle?: number;
  /** Aim power 0..1 (absent = 0); a changing value shows the snail straining. */
  aimPower?: number;
  /** Cosmetic hat (absent = a default picked from the snail's identity). */
  hat?: HatId;
  /** Active snail retreating after its shot (animation). */
  retreating?: boolean;
  /** Research feedback of the snail's team (shimmer flag and persistent shell look). */
  research?: TeamResearchView;
}

/** Fallback team palette, indexed by team order. */
export const TEAM_PALETTE: readonly number[] = TEAM_COLORS;

/** Deterministic palette colour for a team index (wraps). */
export function paletteColour(teamIndex: number): number {
  const n = TEAM_PALETTE.length;
  return TEAM_PALETTE[((teamIndex % n) + n) % n] as number;
}

/** Parses a CSS colour string to hex; returns the palette colour when absent or invalid. */
export function resolveTeamColour(colour: string | undefined, teamIndex: number): number {
  if (colour) {
    try {
      return new Color(colour).getHex();
    } catch {
      /* fall through to palette */
    }
  }
  return paletteColour(teamIndex);
}

/** Pure conversion of a core snapshot into snail render views. */
export function snailViewsFromSnapshot(snapshot: GameSnapshot): SnailView[] {
  const views: SnailView[] = [];
  snapshot.teams.forEach((team, index) => {
    const colour = resolveTeamColour(team.colour, index);
    for (const s of team.snails) {
      const active = snapshot.turn.activeSnailId === s.id;
      const phase = snapshot.turn.phase;
      views.push({
        id: s.id,
        teamId: team.id,
        teamIndex: index,
        colour,
        position: { x: s.position.x, y: s.position.y, z: s.position.z },
        facing: s.facing,
        health: s.health,
        maxHealth: s.maxHealth,
        alive: s.alive,
        name: s.name,
        isActive: active,
        grounded: s.grounded !== false,
        aiming: active && s.alive && phase === 'action' && !snapshot.turn.fired,
        aimAngle: s.aim?.angle ?? 0,
        aimPower: s.aim?.power ?? 0,
        retreating: s.alive && (s.shelled === true || (active && phase === 'retreat')),
      });
    }
  });
  return views;
}
