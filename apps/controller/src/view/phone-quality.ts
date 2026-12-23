/** The player's Quality setting on a phone. */
export const PHONE_QUALITIES = ['auto', 'low', 'medium', 'high'] as const;
/** One choice of {@link PHONE_QUALITIES}. */
export type PhoneQuality = (typeof PHONE_QUALITIES)[number];

/** localStorage keys: the chosen setting and the rung Auto last settled on. */
export const QUALITY_KEY = 'snails.phone-quality';
export const LEVEL_KEY = 'snails.phone-level';

/** The ladder rung a manual setting pins; null lets the governor choose. */
export function pinnedRung(quality: PhoneQuality): number | null {
  return { auto: null, low: 4, medium: 2, high: 0 }[quality];
}

/** Frames per second while somebody else is playing. */
export const WAITING_FPS = 30;
