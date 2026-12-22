/** Cue identifiers, request shape and the pure scaling rules shared by the sound designs. */
import type { VoiceMood } from './voices.js';

/** Identifiers of every synthesised cue. */
export const CUE_IDS = [
  'fire',
  'explosion',
  'splash',
  'hurt',
  'crack',
  'death',
  'shellTap',
  'crystalChime',
  'bonk',
  'goo',
  'sporePuff',
  'ropeTwang',
  'jump',
  'airJump',
  'land',
  'squelch',
  'crateSpawn',
  'crateLand',
  'crateBreak',
  'cratePickup',
  'heal',
  'incoming',
  'siren',
  'waterRise',
  'heartbeat',
  'timerWarning',
  'turnStart',
  'weaponSelect',
  'uiClick',
  'researchStart',
  'researchComplete',
  'hillScored',
  'victory',
  'defeat',
  'sneeze',
  'wallGrow',
  'whirl',
  'acidCloud',
  'saltGlow',
  'mineArm',
  'mineBeep',
  'barrelHiss',
  'barrelBurst',
  'boing',
  'swap',
  'eggStick',
  'backflip',
  'retreat',
  'hatch',
  'voice',
] as const;

/** One cue id. */
export type CueId = (typeof CUE_IDS)[number];

/** A request to play a cue; the optional fields parameterise its sound. */
export interface CueRequest {
  id: CueId;
  /** Weapon id (launch and blast flavour). */
  weaponId?: string;
  /** Blast radius in metres. */
  radius?: number;
  /** Damage amount (hurt loudness). */
  amount?: number;
  /** Impact speed in m/s (landing thud). */
  impact?: number;
  /** Shell material id (tap pitch). */
  material?: string;
  /** Seconds remaining (countdown tick pitch). */
  seconds?: number;
  /** Stereo position, -1 (left) .. 1 (right). */
  pan?: number;
  /** Extra start delay in seconds. */
  delay?: number;
  /** Snail that speaks (voice pitch). */
  snailId?: string;
  /** What the snail is feeling, for `voice`. */
  mood?: VoiceMood;
}

/** Shell tap base pitch in Hz by material id; unknown materials use `default`. */
export const SHELL_TAP_HZ: Readonly<Record<string, number>> = {
  default: 420,
  chalk: 300,
  stone: 240,
  metal: 640,
  bone: 360,
  crystal: 900,
};

/**
 * Blast size and loudness from a radius in metres.
 * @param radius blast radius; missing, negative or non-finite counts as 2.5
 * @returns `size` 0.4..2 (length and pitch drop) and `gain` 0.3..1
 */
export function blastScale(radius: number | undefined): { size: number; gain: number } {
  const r = radius !== undefined && Number.isFinite(radius) && radius >= 0 ? radius : 2.5;
  return {
    size: Math.min(2, Math.max(0.4, r / 2.5)),
    gain: Math.min(1, Math.max(0.3, 0.3 + r * 0.14)),
  };
}

/**
 * Landing thud strength from an impact speed.
 * @param impact impact speed in m/s; missing or non-finite counts as 0
 * @returns `k` 0..1 (0 = a hop, 1 = a hard fall)
 */
export function landScale(impact: number | undefined): number {
  const v = impact !== undefined && Number.isFinite(impact) ? impact : 0;
  return Math.min(1, Math.max(0, v / 14));
}

/**
 * Heartbeat interval for the active snail, or null when health is not low.
 * @param health current hit points
 * @param threshold below this the heartbeat plays
 * @returns milliseconds between beats (faster as health drops)
 */
export function heartbeatIntervalMs(health: number, threshold = 30): number | null {
  if (!(health > 0) || health >= threshold) return null;
  return Math.round(500 + (health / threshold) * 600);
}

/**
 * Pitch of a shell tap for a material.
 * @param material material id or undefined
 */
export function shellTapHz(material: string | undefined): number {
  return (material && SHELL_TAP_HZ[material]) || (SHELL_TAP_HZ.default as number);
}
