import {
  LadderGovernor,
  type GovernorOptions as SharedOptions,
  type LevelChange as SharedChange,
  type QualityTier,
} from '@snails/render';

/** One rung of the quality ladder (index 0 is the best). */
export interface QualityLevel {
  tier: QualityTier;
  /** Extra multiplier on the tier's pixel ratio. */
  pixelRatioScale: number;
  /** Frame cap in fps; 0 means uncapped (display refresh rate). */
  fpsCap: number;
}

/**
 * Quality ladder. The `mobile` tier already has shadows off, so the lower rungs trade resolution
 * and finally frame rate (a steady 30 fps beats an uneven 45).
 */
export const QUALITY_LADDER: readonly QualityLevel[] = [
  { tier: 'mobile', pixelRatioScale: 1, fpsCap: 0 },
  { tier: 'mobile', pixelRatioScale: 0.85, fpsCap: 0 },
  { tier: 'mobile', pixelRatioScale: 0.7, fpsCap: 0 },
  { tier: 'mobile', pixelRatioScale: 0.55, fpsCap: 0 },
  { tier: 'mobile', pixelRatioScale: 0.55, fpsCap: 30 },
];

/** Lowest rung, used by the battery saver. */
export const LOWEST_LEVEL = QUALITY_LADDER.length - 1;

/** Governor tuning. */
export type GovernorOptions = Partial<Omit<SharedOptions<QualityLevel>, 'ladder'>>;

/** Result of a level change. */
export type LevelChange = SharedChange<QualityLevel>;

/** The phone's adaptive quality: the shared {@link LadderGovernor} on the phone ladder. */
export class QualityGovernor extends LadderGovernor<QualityLevel> {
  constructor(options: GovernorOptions = {}) {
    super({ ...options, ladder: QUALITY_LADDER });
  }
}

export { percentile } from '@snails/render';
