import { z } from 'zod';

const V = z.object({ x: z.number(), y: z.number(), z: z.number() });
const int = z.number().int();
const ids = z.array(int);
const phase = z.enum(['intro', 'action', 'fire', 'resolve', 'retreat', 'settle']);
const region = z.object({ min: V, max: V });
const fallen = z.object({
  cellCount: z.number(),
  dropCells: z.number(),
  dropMetres: z.number(),
  bounds: region,
});

/** Shared fields of the two terrain events whose id lists are delta-encoded on the wire. */
const collapsedBase = {
  type: z.literal('terrainCollapsed'),
  removedCells: z.number(),
  fallen: z.array(fallen),
};

/** Events that need no wire transformation (structurally identical to core's `SimEvent`). */
const plain = [
  z.object({ type: z.literal('tick'), tick: int }),
  z.object({
    type: z.literal('turnStarted'),
    teamId: z.string().nullable(),
    snailId: z.string().nullable(),
    turnNumber: int,
  }),
  z.object({ type: z.literal('turnEnded'), teamId: z.string().nullable(), turnNumber: int }),
  z.object({ type: z.literal('phaseChanged'), from: phase, to: phase }),
  z.object({ type: z.literal('windChanged'), strength: z.number(), direction: z.number() }),
  z.object({
    type: z.literal('matchEnded'),
    status: z.enum(['playing', 'won', 'draw']),
    winnerTeamId: z.string().optional(),
    reason: z.enum(['research', 'hill']).optional(),
  }),
  z.object({
    type: z.literal('projectileFired'),
    projectileId: z.string(),
    weaponId: z.string(),
    snailId: z.string(),
    position: V,
    velocity: V,
  }),
  z.object({
    type: z.literal('projectileHit'),
    projectileId: z.string(),
    position: V,
    normal: V,
    weaponId: z.string(),
    ownerSnailId: z.string(),
    snailId: z.string().optional(),
  }),
  z.object({
    type: z.literal('projectileExpired'),
    projectileId: z.string(),
    position: V,
    reason: z.enum(['fuse', 'bounds']),
  }),
  z.object({
    type: z.literal('explosion'),
    position: V,
    radius: z.number(),
    weaponId: z.string(),
  }),
  z.object({
    type: z.literal('snailDamaged'),
    snailId: z.string(),
    amount: z.number(),
    remaining: z.number(),
    sourceSnailId: z.string().nullable(),
    cause: z.enum(['explosion', 'fall', 'status', 'area', 'crate', 'suddenDeath']),
  }),
  z.object({
    type: z.literal('snailDied'),
    snailId: z.string(),
    teamId: z.string(),
    cause: z.enum(['explosion', 'fall', 'drown', 'void', 'status', 'area']),
  }),
  z.object({ type: z.literal('snailDrowned'), snailId: z.string() }),
  z.object({
    type: z.literal('snailLanded'),
    snailId: z.string(),
    impactSpeed: z.number(),
    fallDistance: z.number(),
  }),
  z.object({
    type: z.literal('snailJumped'),
    snailId: z.string(),
    air: z.boolean(),
    flip: z.boolean().optional(),
  }),
  z.object({
    type: z.literal('climbBlocked'),
    snailId: z.string(),
    reason: z.enum(['wall', 'edge']),
  }),
  z.object({ type: z.literal('snailShelled'), snailId: z.string() }),
  z.object({
    type: z.literal('snailRespawned'),
    snailId: z.string(),
    teamId: z.string(),
    position: V,
  }),
  z.object({
    type: z.literal('commandRejected'),
    command: z.enum([
      'move',
      'shell',
      'aim',
      'steer',
      'fire',
      'endTurn',
      'queueResearch',
      'cancelResearch',
    ]),
    reason: z.string(),
  }),
  z.object({
    type: z.literal('statusApplied'),
    snailId: z.string(),
    statusId: z.string(),
    turnsLeft: int,
    magnitude: z.number(),
    sourceSnailId: z.string(),
  }),
  z.object({ type: z.literal('statusExpired'), snailId: z.string(), statusId: z.string() }),
  z.object({
    type: z.literal('areaCreated'),
    areaId: z.string(),
    kind: z.string(),
    position: V,
    radius: z.number(),
    turnsLeft: int,
  }),
  z.object({ type: z.literal('areaExpired'), areaId: z.string(), kind: z.string() }),
  z.object({ type: z.literal('areaMoved'), areaId: z.string(), position: V }),
  z.object({
    type: z.literal('scheduledCreated'),
    scheduledId: z.string(),
    groupId: z.string(),
    weaponId: z.string(),
    position: V,
    turnsLeft: int,
    radius: z.number(),
    style: z.enum(['strike', 'arrival', 'radish']),
  }),
  z.object({
    type: z.literal('scheduledFired'),
    scheduledId: z.string(),
    groupId: z.string(),
    position: V,
  }),
  z.object({ type: z.literal('snailsPulled'), position: V, radius: z.number() }),
  z.object({
    type: z.literal('objectAdded'),
    objectId: z.string(),
    kind: z.enum(['barrel', 'mushroom', 'mine']),
    position: V,
  }),
  z.object({
    type: z.literal('objectTriggered'),
    objectId: z.string(),
    kind: z.enum(['barrel', 'mushroom', 'mine']),
    position: V,
  }),
  z.object({
    type: z.literal('objectRemoved'),
    objectId: z.string(),
    kind: z.enum(['barrel', 'mushroom', 'mine']),
    position: V,
    reason: z.enum(['exploded', 'water', 'expired']),
  }),
  z.object({ type: z.literal('mushroomBounced'), objectId: z.string(), position: V }),
  z.object({ type: z.literal('snailMoved'), snailId: z.string(), from: V, to: V }),
  z.object({
    type: z.literal('ropeAttached'),
    snailId: z.string(),
    anchor: V,
    seconds: z.number(),
  }),
  z.object({ type: z.literal('ropeReleased'), snailId: z.string() }),
  z.object({
    type: z.literal('meleeStruck'),
    snailId: z.string(),
    weaponId: z.string(),
    position: V,
  }),
  z.object({
    type: z.literal('crateSpawned'),
    crateId: z.string(),
    defId: z.string(),
    position: V,
  }),
  z.object({ type: z.literal('crateLanded'), crateId: z.string(), position: V }),
  z.object({
    type: z.literal('crateCollected'),
    crateId: z.string(),
    defId: z.string(),
    snailId: z.string(),
    position: V,
    healed: z.number(),
    damage: z.number(),
    weapons: z.array(z.object({ weaponId: z.string(), count: z.number() })),
    teamId: z.string(),
    text: z.string(),
    statusId: z.string().optional(),
  }),
  z.object({
    type: z.literal('crateDestroyed'),
    crateId: z.string(),
    position: V,
    reason: z.enum(['explosion', 'water']),
  }),
  z.object({
    type: z.literal('suddenDeathStarted'),
    round: int,
    kind: z.enum(['water', 'drain', 'both']),
  }),
  z.object({ type: z.literal('waterRose'), level: z.number(), delta: z.number() }),
  z.object({ type: z.literal('hillMoved'), position: V, radius: z.number() }),
  z.object({
    type: z.literal('hillScored'),
    teamId: z.string(),
    points: z.number(),
    total: z.number(),
  }),
  z.object({
    type: z.literal('calciumChanged'),
    teamId: z.string(),
    delta: z.number(),
    balance: z.number(),
    reason: z.enum([
      'turnIncome',
      'damage',
      'kill',
      'crate',
      'catchUp',
      'techIncome',
      'mossTax',
      'spent',
      'refund',
    ]),
  }),
  z.object({ type: z.literal('researchQueued'), teamId: z.string(), techId: z.string() }),
  z.object({
    type: z.literal('researchStarted'),
    teamId: z.string(),
    techId: z.string(),
    turns: z.number(),
    cost: z.number(),
  }),
  z.object({
    type: z.literal('researchCancelled'),
    teamId: z.string(),
    techId: z.string(),
    refund: z.number(),
  }),
  z.object({ type: z.literal('researchCompleted'), teamId: z.string(), techId: z.string() }),
] as const;

const filledBase = {
  type: z.literal('terrainFilled'),
  centre: V,
  axis: z.object({ x: z.number(), z: z.number() }),
  width: z.number(),
  height: z.number(),
  thickness: z.number(),
  keepOut: z.array(V),
  keepOutRadius: z.number(),
};

const carvedBase = {
  type: z.literal('terrainCarved'),
  centre: V,
  radius: z.number(),
  power: z.number().optional(),
};

/** A simulation event as consumers see it (same shape as core's `SimEvent`). */
export const SimEventData = z.discriminatedUnion('type', [
  ...plain,
  z.object({ ...carvedBase, chunks: ids }),
  z.object({ ...filledBase, chunks: ids }),
  z.object({
    ...collapsedBase,
    chunks: ids,
    cellIndices: ids,
    cellValues: z.array(z.number()),
  }),
]);
/** A simulation event as consumers see it. */
export type SimEventData = z.infer<typeof SimEventData>;

/** A simulation event as sent on the wire: sorted id lists are delta-encoded. */
export const WireEvent = z.discriminatedUnion('type', [
  ...plain,
  z.object({ ...carvedBase, chunkDeltas: ids }),
  z.object({ ...filledBase, chunkDeltas: ids }),
  z.object({
    ...collapsedBase,
    chunkDeltas: ids,
    cellDeltas: ids,
    cellValues: z.array(z.number()),
  }),
]);
/** Wire form of a simulation event. */
export type WireEvent = z.infer<typeof WireEvent>;

/** Batch of simulation events produced by one or more ticks. */
export const EventBatch = z.object({
  type: z.literal('eventBatch'),
  tick: int.nonnegative(),
  events: z.array(WireEvent),
});
/** Event batch message. */
export type EventBatch = z.infer<typeof EventBatch>;

/**
 * Ordered log of every terrain-changing event (`terrainCarved`, `terrainCollapsed`) of the running
 * match, sent to a late or reconnecting client right after `matchStarted` and before the first
 * snapshot. Clients apply it silently (no explosion, dust or sound effects) in one batch.
 */
export const TerrainHistory = z.object({
  type: z.literal('terrainHistory'),
  /** Simulation tick the history is current to. */
  tick: int.nonnegative(),
  events: z.array(WireEvent),
});
/** Terrain history message. */
export type TerrainHistory = z.infer<typeof TerrainHistory>;

/** Whether a simulation event changes the terrain (and so belongs in the history). */
export function isTerrainEvent(e: { type: string }): boolean {
  return e.type === 'terrainCarved' || e.type === 'terrainCollapsed' || e.type === 'terrainFilled';
}

/** Delta-encodes an ascending id list (first value kept as is). */
export function deltaEncode(values: readonly number[]): number[] {
  return values.map((v, i) => (i === 0 ? v : v - (values[i - 1] as number)));
}

/** Inverse of {@link deltaEncode}. */
export function deltaDecode(deltas: readonly number[]): number[] {
  const out: number[] = [];
  let acc = 0;
  for (const d of deltas) {
    acc += d;
    out.push(acc);
  }
  return out;
}

function encodeEvent(e: SimEventData): WireEvent {
  if (e.type === 'terrainCarved' || e.type === 'terrainFilled') {
    const { chunks, ...rest } = e;
    return { ...rest, chunkDeltas: deltaEncode(chunks) };
  }
  if (e.type === 'terrainCollapsed') {
    const { chunks, cellIndices, ...rest } = e;
    return { ...rest, chunkDeltas: deltaEncode(chunks), cellDeltas: deltaEncode(cellIndices) };
  }
  return e;
}

function decodeEvent(e: WireEvent): SimEventData {
  if (e.type === 'terrainCarved' || e.type === 'terrainFilled') {
    const { chunkDeltas, ...rest } = e;
    return { ...rest, chunks: deltaDecode(chunkDeltas) };
  }
  if (e.type === 'terrainCollapsed') {
    const { chunkDeltas, cellDeltas, ...rest } = e;
    return { ...rest, chunks: deltaDecode(chunkDeltas), cellIndices: deltaDecode(cellDeltas) };
  }
  return e;
}

/** Builds an event batch message. Chunk and cell index lists must be ascending. */
export function encodeEventBatch(tick: number, events: readonly SimEventData[]): EventBatch {
  return { type: 'eventBatch', tick, events: events.map(encodeEvent) };
}

/** Expands a batch back into simulation events. */
export function decodeEventBatch(batch: EventBatch): SimEventData[] {
  return batch.events.map(decodeEvent);
}

/** Expands a terrain history back into simulation events. */
export function decodeTerrainHistory(msg: TerrainHistory): SimEventData[] {
  return msg.events.map(decodeEvent);
}
