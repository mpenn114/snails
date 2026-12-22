import { z } from 'zod';

/** A point of the arena surface: metres along x, metres above the water line. */
const Knot = z.tuple([z.number().min(0), z.number().min(-4).max(14)]);

/** A spot on the ground, in metres. */
const Spot = z.object({ x: z.number().min(0), z: z.number().min(0) });

/**
 * A hand-made arena: a surface profile along x (uniform along z, sloping into the water at the z
 * edges) plus optional pits that cut a puddle into it.
 */
export const ArenaSchema = z.object({
  length: z.number().min(16).max(64),
  width: z.number().min(10).max(32).default(14),
  profile: z.array(Knot).min(2),
});
/** Parsed arena. */
export type Arena = z.infer<typeof ArenaSchema>;

/** What has to happen to clear a trial. */
export const ObjectiveSchema = z.discriminatedUnion('type', [
  /** Every target snail dies. */
  z.object({ type: z.literal('destroy') }),
  /** Every target dies, all of them in the drink. */
  z.object({ type: z.literal('drown') }),
  /** Every target dies from a single shot. */
  z.object({ type: z.literal('oneShot') }),
  /** Your snail comes to rest within `radius` of a spot. */
  z.object({
    type: z.literal('reach'),
    x: z.number(),
    z: z.number(),
    radius: z.number().positive(),
  }),
  /** Your snail is still alive after this many of your turns (the water keeps rising). */
  z.object({
    type: z.literal('survive'),
    turns: z.number().int().positive(),
    waterRise: z.number(),
  }),
]);
/** Parsed objective. */
export type Objective = z.infer<typeof ObjectiveSchema>;

/** One scripted player action, used by solutions and tests. */
export const TrialActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('fire'),
    weapon: z.string(),
    angle: z.number(),
    power: z.number(),
    facing: z.number(),
  }),
  z.object({
    type: z.literal('move'),
    facing: z.number(),
    ticks: z.number().int().nonnegative(),
    hop: z.enum(['jump', 'backflip']).optional(),
  }),
  z.object({ type: z.literal('end') }),
]);
/** A scripted action. */
export type TrialAction = z.infer<typeof TrialActionSchema>;

/**
 * A solo challenge as data. Stars are awarded on `par.metric`: with `shots` or `turns` lower is
 * better (`three` and `two` are ceilings); with `health` higher is better (floors).
 */
export const TrialSchema = z.object({
  id: z.string().min(1),
  chapter: z.number().int().min(1),
  title: z.string().min(1).max(40),
  brief: z.string().min(1).max(140),
  hint: z.string().min(1).max(140),
  seed: z.number().int().nonnegative(),
  arena: ArenaSchema,
  player: Spot,
  targets: z.array(Spot.extend({ health: z.number().int().positive().default(100) })),
  objects: z.array(Spot.extend({ kind: z.enum(['barrel', 'mushroom']) })).default([]),
  /** Uses per weapon; anything not listed is unavailable. */
  loadout: z.record(z.string(), z.number().int().min(1).max(99)),
  /** Constant wind: `[strength m/s^2, direction rad]`. */
  wind: z.tuple([z.number().min(0), z.number()]).default([0, 0]),
  objective: ObjectiveSchema,
  par: z.object({
    metric: z.enum(['shots', 'turns', 'health']),
    three: z.number(),
    two: z.number(),
  }),
  /** The trial is failed once this many of your turns have gone by without success. */
  maxTurns: z.number().int().positive(),
});
/** A parsed trial definition. */
export type TrialDefinition = z.infer<typeof TrialSchema>;
/** A trial as authored (defaults may be omitted). */
export type TrialInput = z.input<typeof TrialSchema>;
