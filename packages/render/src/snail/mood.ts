/**
 * The snail's "acting" layer: combines event reactions with what it is doing (aiming, charging,
 * watching a projectile, low health) into a mouth shape, head pose and gaze. Pure.
 */
import type { ExpressionKind, ExpressionPose } from './snail-expression.js';
import type { IdlePose } from './idle-life.js';
import type { MouthShape } from './mouth.js';

/** A projectile worth watching, in the snail's local frame. */
export interface ThreatView {
  /** Heading from the facing direction, radians (positive to +Z's side of the yaw). */
  yaw: number;
  /** Elevation, radians. */
  pitch: number;
  /** Fear 0..1 (0 = merely interesting). */
  fear: number;
}

/** Inputs of {@link composeMood}. */
export interface MoodInput {
  time: number;
  health: number;
  aiming: boolean;
  aimAngle: number;
  /** 0..1 how hard the snail is straining to charge a shot. */
  effort: number;
  face: ExpressionPose;
  strength: (kind: ExpressionKind) => number;
  idle: IdlePose;
  threat: ThreatView | null;
}

/** The acting pose the rig applies on top of the body animation. */
export interface Mood {
  mouth: MouthShape;
  headYaw: number;
  headPitch: number;
  /** Head pulled back (x) and down (y), metres. */
  headX: number;
  headY: number;
  /** Iris rotation. */
  gazeYaw: number;
  gazePitch: number;
  /** Extra lid closure. */
  lid: number;
  pupil: number;
  /** Body tremble amplitude, radians. */
  tremble: number;
  /** Happy hopping height, metres. */
  hop: number;
  /** Extra vertical squash (negative = flatter). */
  squash: number;
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** Which mouth wins, most urgent first. */
function mouthFor(i: MoodInput, fear: number, low: boolean): MouthShape {
  if (i.face.dizzy > 0.3) return 'wavy';
  if (i.strength('hit') > 0.3) return 'grit';
  if (fear > 0.35 || i.strength('scare') > 0.3 || i.strength('fire') > 0.55) return 'open';
  if (i.strength('cheer') > 0.2) return 'grin';
  if (i.strength('sad') > 0.2) return 'frown';
  if (i.effort > 0.3) return 'grit';
  if (i.idle.yawn > 0.35) return 'open';
  if (low) return 'wavy';
  return i.idle.grin > 0.4 ? 'grin' : 'smile';
}

/** Composes the acting pose. */
export function composeMood(i: MoodInput): Mood {
  const fear = i.threat?.fear ?? 0;
  const low = i.health < 0.3;
  const cower = low ? 1 - i.health / 0.3 : 0;
  const cheer = i.strength('cheer');
  const sad = i.strength('sad');
  const tuck = clamp(Math.max(i.face.retract, fear * 0.7, cower * 0.85), 0, 1);
  const watch = i.threat ? 1 : 0;
  const tYaw = clamp(i.threat?.yaw ?? 0, -1.3, 1.3);
  const tPitch = clamp(i.threat?.pitch ?? 0, -0.5, 1.1);
  const aim = i.aiming ? i.aimAngle : 0;
  return {
    mouth: mouthFor(i, fear, low),
    headYaw: i.idle.yaw * (1 - watch) + tYaw * 0.4,
    headPitch:
      i.idle.pitch +
      clamp(aim, -0.4, 1.2) * 0.22 +
      tPitch * 0.25 -
      sad * 0.16 +
      i.face.kick * 0.2 +
      cheer * 0.12 -
      cower * 0.12 +
      i.effort * -0.08 +
      i.idle.yawn * 0.18,
    headX: -0.17 * tuck - 0.12 * i.face.kick,
    headY: -0.13 * tuck - 0.05 * sad,
    gazeYaw: clamp(i.idle.eyeYaw * (1 - watch) + tYaw * 0.55, -0.55, 0.55),
    gazePitch: clamp(
      i.idle.eyePitch +
        clamp(aim, -0.5, 1) * 0.45 +
        tPitch * 0.6 -
        sad * 0.35 +
        i.face.look[1] * 0.7,
      -0.45,
      0.55,
    ),
    lid: Math.max(sad * 0.15, i.effort * 0.3, i.idle.yawn * 0.85, i.idle.lid),
    pupil: fear > 0.2 ? 1 - 0.35 * fear : low ? 0.85 : 1,
    tremble: Math.max(fear * 0.035, cower * 0.02, i.effort * 0.018),
    hop: cheer * Math.abs(Math.sin(i.time * 8.5)) * 0.16 + i.idle.hop,
    squash: -0.14 * tuck - 0.07 * sad - 0.08 * i.effort + i.idle.squash,
  };
}
