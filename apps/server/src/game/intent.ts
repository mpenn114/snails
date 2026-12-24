import type { Command, Snail } from '@snails/core';
import type { ClientMessage } from '@snails/protocol';

/** Intent messages a controller may send during a match (a validated protocol subset). */
export type TurnIntent = Extract<
  ClientMessage,
  {
    type:
      | 'move'
      | 'jump'
      | 'backflip'
      | 'shellRetreat'
      | 'aim'
      | 'steer'
      | 'selectWeapon'
      | 'fire'
      | 'endTurn';
  }
>;

/** Research intents; legal in any phase, not only on the sender's turn. */
export type ResearchIntent = Extract<ClientMessage, { type: 'queueResearch' | 'cancelResearch' }>;

/** Every in-match intent. */
export type GameIntent = TurnIntent | ResearchIntent;

/** Result of applying an intent. */
export type IntentResult = { ok: true } | { ok: false; reason: string };

/** Intents a player may still send during the retreat window after a shot. */
export const RETREAT_INTENTS: ReadonlySet<string> = new Set([
  'move',
  'jump',
  'backflip',
  'shellRetreat',
  'endTurn',
]);

/** Per-team mutable controller state kept between intents. */
export interface TeamControlState {
  direction: -1 | 0 | 1;
  /** Standing turn input -1..1 from the last move intent. */
  turn: number;
  /** Analogue crawl speed 0..1 from the last move intent (absent = 1). */
  magnitude?: number;
  weaponId: string;
}

export const HALF_PI = Math.PI / 2;

/** Clamps a number into `[lo, hi]`; non-finite values become `lo`. */
export function clamp(v: number, lo: number, hi: number): number {
  if (!Number.isFinite(v)) return lo;
  return Math.min(hi, Math.max(lo, v));
}

/**
 * Converts an intent into a core command for the active snail, updating `control`.
 * Returns null for intents that only change controller state (selectWeapon).
 */
export function intentToCommand(
  intent: TurnIntent,
  snail: Snail,
  teamId: string,
  control: TeamControlState,
): Command | null {
  switch (intent.type) {
    case 'move':
      control.direction = intent.direction === 'left' ? -1 : intent.direction === 'right' ? 1 : 0;
      control.turn = clamp(intent.turn ?? 0, -1, 1);
      control.magnitude = clamp(intent.magnitude ?? 1, 0, 1);
      return {
        type: 'move',
        snailId: snail.id,
        direction: control.direction,
        turn: control.turn,
        magnitude: control.magnitude,
      };
    case 'jump':
      return {
        type: 'move',
        snailId: snail.id,
        direction: control.direction,
        turn: control.turn,
        magnitude: control.magnitude ?? 1,
        jump: true,
      };
    case 'backflip':
      return {
        type: 'move',
        snailId: snail.id,
        direction: control.direction,
        turn: control.turn,
        magnitude: control.magnitude ?? 1,
        backflip: true,
      };
    case 'shellRetreat':
      return { type: 'shell', snailId: snail.id };
    case 'aim':
      return {
        type: 'aim',
        snailId: snail.id,
        angle: clamp(intent.angle, -HALF_PI, HALF_PI),
        power: clamp(intent.power, 0, 1),
        ...(intent.facing !== undefined && Number.isFinite(intent.facing)
          ? { facing: intent.facing }
          : {}),
      };
    case 'steer':
      return { type: 'steer', snailId: snail.id, input: clamp(intent.input, -1, 1) };
    case 'fire':
      return { type: 'fire', snailId: snail.id, weaponId: control.weaponId, sighted: true };
    case 'endTurn':
      return { type: 'endTurn', teamId };
    case 'selectWeapon':
      return null;
  }
}
