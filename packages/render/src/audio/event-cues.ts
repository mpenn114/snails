import type { SimEvent } from '@snails/core';
import { crackStateFor } from '../snail/crack-damage.js';
import type { CueRequest } from './recipes.js';

/** Max health assumed when the mapper cannot look a snail up. */
export const DEFAULT_MAX_HEALTH = 100;

/** Landings slower than this (m/s) make no sound. */
export const MIN_LAND_SPEED = 3;

/** Options for the event mapper. */
export interface EventCueOptions {
  /** Shell material of a snail, for tap pitch and crystal chime; unknown yields the default. */
  materialOf?: (snailId: string) => string | undefined;
  /** Max health of a snail, so the crack cue matches the shell's crack state; default 100. */
  maxHealthOf?: (snailId: string) => number | undefined;
}

/** Maps simulation events to cue requests. */
export interface EventCueMapper {
  /** Cues for a batch of events (possibly none). */
  map(events: readonly SimEvent[]): CueRequest[];
}

function damaged(
  e: Extract<SimEvent, { type: 'snailDamaged' }>,
  opts: EventCueOptions,
): CueRequest[] {
  const out: CueRequest[] = [{ id: 'hurt', amount: e.amount }];
  const max = opts.maxHealthOf?.(e.snailId) ?? DEFAULT_MAX_HEALTH;
  if (max <= 0 || e.remaining <= 0) return out;
  const before = crackStateFor((e.remaining + e.amount) / max);
  if (crackStateFor(e.remaining / max) !== before) out.push({ id: 'crack' });
  return out;
}

function hit(e: Extract<SimEvent, { type: 'projectileHit' }>, opts: EventCueOptions): CueRequest[] {
  if (!e.snailId) return [];
  const material = opts.materialOf?.(e.snailId);
  return [
    material === 'crystal'
      ? { id: 'crystalChime', material }
      : { id: 'shellTap', ...(material ? { material } : {}) },
  ];
}

type Of<T extends SimEvent['type']> = Extract<SimEvent, { type: T }>;

function collected(e: Of<'crateCollected'>): CueRequest[] {
  return e.healed > 0
    ? [{ id: 'cratePickup' }, { id: 'heal', delay: 0.15 }]
    : [{ id: 'cratePickup' }];
}

const AREA_CUES: Readonly<Record<string, CueRequest['id']>> = {
  'base:spore-cloud': 'sporePuff',
  'base:acid-cloud': 'acidCloud',
  'base:salt-patch': 'saltGlow',
};

const SCHEDULE_CUES: Readonly<Record<string, CueRequest['id']>> = {
  'base:egg-timer': 'eggStick',
  'base:salt-lamp': 'saltGlow',
};

type Handlers = { [T in SimEvent['type']]?: (e: Of<T>, opts: EventCueOptions) => CueRequest[] };

const HANDLERS: Handlers = {
  projectileFired: (e) => [{ id: 'fire', weaponId: e.weaponId }],
  explosion: (e) => [{ id: 'explosion', weaponId: e.weaponId, radius: e.radius }],
  projectileHit: hit,
  snailDamaged: damaged,
  meleeStruck: (e) => [{ id: e.weaponId === 'base:pepper-sneeze' ? 'sneeze' : 'bonk' }],
  terrainFilled: () => [{ id: 'wallGrow' }],
  snailsPulled: () => [{ id: 'whirl' }],
  snailMoved: () => [{ id: 'swap' }],
  mushroomBounced: () => [{ id: 'boing' }],
  objectAdded: (e) => (e.kind === 'mine' ? [{ id: 'mineArm' }] : []),
  objectTriggered: (e) => [{ id: e.kind === 'mine' ? 'mineBeep' : 'barrelHiss' }],
  objectRemoved: (e) =>
    e.reason === 'water'
      ? [{ id: 'splash' }]
      : e.kind === 'barrel' && e.reason === 'exploded'
        ? [{ id: 'barrelBurst' }]
        : [],
  snailJumped: (e) => [{ id: e.flip ? 'backflip' : e.air ? 'airJump' : 'jump' }],
  climbBlocked: () => [],
  snailShelled: () => [{ id: 'retreat' }],
  snailRespawned: () => [{ id: 'hatch' }],
  // Tiny hops stay silent so slope bumps do not thud.
  snailLanded: (e) =>
    e.impactSpeed >= MIN_LAND_SPEED ? [{ id: 'land', impact: e.impactSpeed }] : [],
  areaCreated: (e) => [{ id: AREA_CUES[e.kind] ?? 'goo' }],
  ropeAttached: () => [{ id: 'ropeTwang' }],
  scheduledCreated: (e) => [{ id: SCHEDULE_CUES[e.weaponId] ?? 'incoming' }],
  crateSpawned: () => [{ id: 'crateSpawn' }],
  crateLanded: () => [{ id: 'crateLand' }],
  crateCollected: collected,
  crateDestroyed: (e) => [{ id: e.reason === 'water' ? 'splash' : 'crateBreak' }],
  suddenDeathStarted: () => [{ id: 'siren' }],
  waterRose: () => [{ id: 'waterRise' }],
  researchStarted: () => [{ id: 'researchStart' }],
  researchCompleted: () => [{ id: 'researchComplete' }],
  snailDied: () => [{ id: 'death' }],
  snailDrowned: () => [{ id: 'splash' }],
  turnStarted: (e) => (e.teamId ? [{ id: 'turnStart' }] : []),
  hillScored: () => [{ id: 'hillScored' }],
  matchEnded: (e) =>
    e.status === 'won' ? [{ id: 'victory' }] : e.status === 'draw' ? [{ id: 'defeat' }] : [],
};

/**
 * Maps one event to cues.
 * @param e simulation event
 * @param opts mapper options
 */
export function cuesForEvent(e: SimEvent, opts: EventCueOptions = {}): CueRequest[] {
  const handler = HANDLERS[e.type] as
    ((e: SimEvent, opts: EventCueOptions) => CueRequest[]) | undefined;
  return handler ? handler(e, opts) : [];
}

/**
 * Creates the event mapper.
 * @param opts mapper options
 */
export function createEventCueMapper(opts: EventCueOptions = {}): EventCueMapper {
  return { map: (events) => events.flatMap((e) => cuesForEvent(e, opts)) };
}
