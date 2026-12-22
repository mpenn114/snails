import type { Vec3 } from '@snails/core';

/** Static roster entry of a snail. */
export interface RosterSnail {
  id: string;
  name: string;
  teamId: string;
}

/** Static roster entry of a team. */
export interface RosterTeam {
  id: string;
  name: string;
  colour: string;
}

/** Who is playing, as announced at match start. */
export interface Roster {
  teams: readonly RosterTeam[];
  snails: readonly RosterSnail[];
}

/** Accumulated statistics of one snail. */
export interface SnailStats {
  snailId: string;
  name: string;
  teamId: string;
  /** Damage dealt to enemies. */
  damageDealt: number;
  damageTaken: number;
  /** Damage dealt to itself. */
  selfDamage: number;
  /** Damage dealt to team mates. */
  friendlyDamage: number;
  kills: number;
  deaths: number;
  drowned: number;
  /** Turns in which it fired, and in which that fire hurt an enemy. */
  shots: number;
  hits: number;
  /** Most enemy damage in one turn. */
  bestShot: number;
  /** Longest distance (m) from the firing spot to a blast that hurt an enemy. */
  longestHit: number;
  /** Most damage done to itself in one turn. */
  worstSelfOwn: number;
  /** Metres crawled. */
  distance: number;
  crates: number;
  healed: number;
}

/** Announcer situations, in rising order of priority. */
export const SITUATIONS = [
  'crate',
  'miss',
  'bigMiss',
  'longShot',
  'bigHit',
  'kill',
  'drowned',
  'friendlyFire',
  'selfHit',
  'comeback',
  'multiKill',
  'firstBlood',
  'lastSnail',
  'suddenDeath',
] as const;
/** An announcer situation. */
export type Situation = (typeof SITUATIONS)[number];

/** Something the presentation should show, derived from the event stream. */
export type Moment =
  | { type: 'damage'; snailId: string; amount: number; position: Vec3; critical: boolean }
  | { type: 'heal'; snailId: string; amount: number; position: Vec3 }
  | { type: 'splash'; snailId: string; position: Vec3 }
  | { type: 'miss'; position: Vec3 }
  | { type: 'fired'; snailId: string; weaponId: string }
  | { type: 'crate'; snailId: string; position: Vec3; text: string }
  | {
      type: 'kill';
      victimId: string;
      killerId: string | null;
      weaponId: string | null;
      cause: string;
    }
  | { type: 'announce'; situation: Situation; snail: string; team: string };
