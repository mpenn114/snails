import { z } from 'zod';

/** The quick reactions a waiting player can pop over their snail. */
export const EMOTES = [
  'laugh',
  'gasp',
  'taunt',
  'love',
  'cry',
  'applause',
  'sleepy',
  'salty',
] as const;
/** A quick reaction. */
export const EmoteId = z.enum(EMOTES);
export type EmoteId = z.infer<typeof EmoteId>;
/** Minimum milliseconds between two emotes of one player. */
export const EMOTE_COOLDOWN_MS = 3000;

/** What a waiting player thinks the current shot will do. */
export const PredictionCall = z.enum(['hit', 'miss', 'kill']);
export type PredictionCall = z.infer<typeof PredictionCall>;

/** Pop a reaction. Cosmetic only; never affects the match. */
export const Emote = z.object({ type: z.literal('emote'), emote: EmoteId });
/** Call the outcome of the current turn (once per turn, not your own). Cosmetic only. */
export const Predict = z.object({ type: z.literal('predict'), call: PredictionCall });

/** A player reacted; `snailId` is the snail the bubble sits over (absent when all are gone). */
export const EmoteShown = z.object({
  type: z.literal('emoteShown'),
  emote: EmoteId,
  playerId: z.string(),
  snailId: z.string().optional(),
});

/** How a turn's predictions turned out, with the running standings of every predictor. */
export const PredictionResult = z.object({
  type: z.literal('predictionResult'),
  /** `void` when nothing was fired: no points and streaks are kept. */
  outcome: z.enum(['hit', 'miss', 'kill', 'void']),
  standings: z.array(
    z.object({
      playerId: z.string(),
      name: z.string(),
      teamId: z.string(),
      /** This turn's call, if the player made one. */
      call: PredictionCall.optional(),
      points: z.number().int().nonnegative(),
      streak: z.number().int().nonnegative(),
    }),
  ),
});
export type PredictionResult = z.infer<typeof PredictionResult>;

/** Messages of the waiting-player features. */
export type SocialIntent = z.infer<typeof Emote> | z.infer<typeof Predict>;
