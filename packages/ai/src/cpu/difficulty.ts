import type { AccuracyCurve } from './accuracy.js';
import type { NoviceAim } from './novice.js';
import type { Difficulty } from './types.js';

/** How one difficulty level plays ([ai.md](../../../../docs/ai.md) "Difficulty levels"). */
export interface DifficultyProfile {
  /** Gaussian standard deviation of aim error: `angle` in radians, `power` as a fraction. */
  aimNoise: { angle: number; power: number };
  /** Total `predictImpact` calls the aiming solver may spend per turn (split across weapons). */
  samples: number;
  /** Total deterministic work per turn (`predictImpact` calls over shots, moves-then-shots and replies). */
  thinkBudget: number;
  /** Chance (0..1) that the CPU plans its shot as if there were no wind. */
  ignoresWindChance: number;
  /** Candidate movement scripts simulated per turn (0 disables movement). */
  movementCandidates: number;
  /** Chance (0..1) of considering movement when the current spot offers no good shot. */
  movementChance: number;
  /** Chance (0..1) of taking the second-best shot for variety. */
  epsilon: number;
  /** Visible second thoughts: aim changes shown before the shot is settled on. */
  dithers: number;
  /** Ticks the CPU sits and thinks before doing anything. */
  hesitation: number;
  /** Always retreats after a shot, and away from water and ledges. */
  wary: boolean;
  /** Chance of a good shot by range; other shots miss believably (see `accuracy.ts`). */
  accuracy: AccuracyCurve;
  /** Lesser levels: a hit rate checked against the real outcome (replaces `accuracy`). */
  novice?: NoviceAim;
  /** Two-turn lookahead: weigh the best enemy reply to each of the top shots. */
  lookahead: boolean;
}

const DEG = Math.PI / 180;

/** Per-difficulty tuning (Regular is the docs' "Gardener" level). */
export const DIFFICULTY_PROFILES: Readonly<Record<Difficulty, DifficultyProfile>> = {
  rookie: {
    aimNoise: { angle: 1.2 * DEG, power: 0.02 },
    samples: 250,
    thinkBudget: 350,
    ignoresWindChance: 0.1,
    movementCandidates: 6,
    movementChance: 0.15,
    epsilon: 0.2,
    dithers: 2,
    hesitation: 50,
    wary: false,
    accuracy: [
      [10, 0.14],
      [20, 0.09],
      [35, 0.04],
    ],
    novice: { hit: 0.36, fresh: 0.5, gentleRounds: 3, noLedgeRounds: 2 },
    lookahead: false,
  },
  regular: {
    aimNoise: { angle: 0.8 * DEG, power: 0.015 },
    samples: 400,
    thinkBudget: 550,
    ignoresWindChance: 0,
    movementCandidates: 12,
    movementChance: 0.6,
    epsilon: 0.1,
    dithers: 0,
    hesitation: 20,
    wary: false,
    accuracy: [
      [10, 0.46],
      [20, 0.36],
      [35, 0.24],
    ],
    novice: { hit: 0.47, fresh: 0.7, gentleRounds: 0, noLedgeRounds: 0 },
    lookahead: false,
  },
  veteran: {
    aimNoise: { angle: 0.5 * DEG, power: 0.01 },
    samples: 450,
    thinkBudget: 600,
    ignoresWindChance: 0,
    movementCandidates: 12,
    movementChance: 1,
    epsilon: 0.05,
    dithers: 0,
    hesitation: 0,
    wary: true,
    accuracy: [
      [10, 0.82],
      [20, 0.72],
      [35, 0.55],
    ],
    lookahead: false,
  },
  mastermind: {
    aimNoise: { angle: 0.3 * DEG, power: 0.008 },
    samples: 520,
    thinkBudget: 480,
    ignoresWindChance: 0,
    movementCandidates: 14,
    movementChance: 1,
    epsilon: 0.02,
    dithers: 0,
    hesitation: 0,
    wary: true,
    accuracy: [
      [10, 1],
      [20, 1],
      [35, 0.85],
    ],
    lookahead: true,
  },
};

/** A casual person with a crosshair and a power meter and no research: the balance yardstick. */
export const CASUAL_PROFILE: DifficultyProfile = {
  ...DIFFICULTY_PROFILES.regular,
  novice: undefined,
  accuracy: [
    [10, 0.55],
    [20, 0.35],
    [35, 0.15],
  ],
};
