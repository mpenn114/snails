import type { WeaponDefinition } from '../content/types.js';
import { distance } from '../math/vec3.js';
import { FIXED_DT } from '../physics/ballistics.js';
import { resolveMotion } from '../physics/motion.js';
import { blastEffect } from '../physics/explosion.js';
import {
  findContact,
  mushroomBounce,
  outOfBounds,
  type Contact,
} from '../physics/projectile-system.js';
import type { SimContext } from '../sim/types.js';
import type { Aim, Projectile, Vec3, Wind } from '../state/types.js';
import { computeLaunch } from './combat.js';

/** What a shot is predicted from: the same terrain and state the simulation collides against. */
export interface ShotScene extends Pick<SimContext, 'terrain' | 'state'> {
  wind: Wind;
}

/** One shooter's aim. */
export interface ShotInput {
  snailId: string;
  position: Vec3;
  /** World yaw, as in `Snail.facing`. */
  facing: number;
  aim: Aim;
  weapon: Pick<WeaponDefinition, 'id' | 'launch' | 'motion' | 'fuseSeconds' | 'melee'>;
}

/** The predicted flight up to where it first meets something. */
export interface PredictedShot {
  /** Path from the muzzle, about ten points a second, ending at the impact. */
  points: Vec3[];
  /** First impact (or where the fuse runs out); null when the shot leaves the world. */
  impact: Vec3 | null;
  /** Snail struck directly, if any. */
  snailId: string | null;
  /** Flight time in seconds. */
  seconds: number;
}

/** Sim steps between two stored path points. */
const STEPS_PER_POINT = 6;
/** Longest flight followed (seconds). */
const MAX_SECONDS = 12;

function melee(input: ShotInput, reach: number): PredictedShot {
  const { position: p, facing } = input;
  const impact = {
    x: p.x + Math.cos(facing) * reach,
    y: p.y,
    z: p.z - Math.sin(facing) * reach,
  };
  return { points: [{ ...p }, impact], impact, snailId: null, seconds: 0 };
}

/**
 * Flies a shot exactly as the projectile system would (same launch, motion step, wind and
 * collision test) until its first impact, fuse expiry or leaving the world. Weapons that tunnel
 * carry on through terrain the way their motion does. Pure: nothing is mutated.
 */
export function predictShot(scene: ShotScene, input: ShotInput): PredictedShot {
  const { weapon } = input;
  if (weapon.melee) return melee(input, weapon.melee.reach);
  const { motion, strategy } = resolveMotion(weapon.motion);
  const range = strategy.previewRange?.(motion) ?? Infinity;
  const shot = computeLaunch(input.position, input.facing, input.aim, weapon.launch);
  const p: Projectile = {
    id: 'preview',
    ...shot,
    ownerSnailId: input.snailId,
    weaponId: weapon.id,
    radius: weapon.launch.projectileRadius,
    age: 0,
    maxAge: weapon.fuseSeconds > 0 ? weapon.fuseSeconds : MAX_SECONDS,
    gravityScale: weapon.launch.gravityScale,
    windScale: weapon.launch.windScale,
    motion,
  };
  const points: Vec3[] = [{ ...p.position }];
  const end = (impact: Vec3 | null, snailId: string | null): PredictedShot => {
    if (impact) points.push({ ...impact });
    return { points, impact, snailId, seconds: p.age };
  };
  for (let step = 1; ; step++) {
    const next = strategy.step(p, motion, scene.wind, FIXED_DT);
    const contact: Contact | null = findContact(scene, p, next.position);
    if (contact?.mushroomId !== undefined) {
      Object.assign(p, mushroomBounce({ ...p, velocity: next.velocity }, contact));
    } else if (contact && (range === Infinity || contact.snailId !== undefined)) {
      return end(contact.position, contact.snailId ?? null);
    } else {
      p.position = next.position;
      p.velocity = next.velocity;
    }
    p.age += FIXED_DT;
    if (outOfBounds(scene, p.position)) return end(null, null);
    if (p.age >= p.maxAge || distance(shot.position, p.position) >= range) {
      return end(p.position, null);
    }
    if (step % STEPS_PER_POINT === 0) points.push({ ...p.position });
  }
}

/** Expected damage to one snail from the weapon's blasts at `impact`. */
export interface PredictedHit {
  snailId: string;
  damage: number;
}

/**
 * Damage the weapon's immediate `damage` effects would do around `impact`, before tech and team
 * modifiers. Delayed, spawned and split effects are not counted.
 */
export function predictHits(
  weapon: Pick<WeaponDefinition, 'effects' | 'melee'>,
  impact: Vec3,
  snails: readonly { id: string; position: Vec3; alive: boolean }[],
  ownerSnailId: string,
): PredictedHit[] {
  const total = new Map<string, number>();
  for (const e of weapon.effects) {
    if (e.type !== 'damage') continue;
    const spec = {
      radius: e.radius,
      maxDamage: e.maxDamage,
      knockback: e.knockback ?? 0,
      falloff: e.falloff ?? 'linear',
    } as const;
    for (const s of snails) {
      if (!s.alive || (weapon.melee && s.id === ownerSnailId)) continue;
      const { damage } = blastEffect(spec, impact, s.position);
      if (damage > 0) total.set(s.id, (total.get(s.id) ?? 0) + damage);
    }
  }
  return [...total]
    .map(([snailId, damage]) => ({ snailId, damage }))
    .sort((a, b) => b.damage - a.damage);
}
