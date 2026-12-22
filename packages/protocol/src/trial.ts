import { z } from 'zod';

/** Id of a solo trial, or `daily` for today's challenge. */
export const TrialId = z.string().regex(/^[a-z0-9-]{1,40}$/);

/** The host starts (or restarts, or moves on to) a solo trial. */
export const StartTrial = z.object({ type: z.literal('startTrial'), trialId: TrialId });

/**
 * The hand-made arena of a trial. Trial terrain is not generated from the seed, so clients build it
 * from this with `generateArenaTerrain`.
 */
export const TrialRef = z.object({
  id: z.string(),
  arena: z.object({
    length: z.number(),
    width: z.number(),
    profile: z.array(z.tuple([z.number(), z.number()])),
  }),
});
/** A trial reference type. */
export type TrialRef = z.infer<typeof TrialRef>;

/** Where a running trial stands; sent whenever something in it changes. */
export const TrialState = z.object({
  type: z.literal('trialState'),
  trialId: z.string(),
  status: z.enum(['playing', 'won', 'lost']),
  /** 1 to 3 once won, else 0. */
  stars: z.number().int().min(0).max(3),
  shots: z.number().int().nonnegative(),
  /** Player turns begun, the current one included. */
  turns: z.number().int().nonnegative(),
  targets: z.number().int().nonnegative(),
  targetsLeft: z.number().int().nonnegative(),
  /** The player's remaining health. */
  health: z.number().nonnegative(),
});
/** A trial state message. */
export type TrialState = z.infer<typeof TrialState>;
