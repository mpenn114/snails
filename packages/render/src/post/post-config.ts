import type { PostMode, QualityTier } from '../quality.js';
import { tierProfile } from '../quality.js';

/** Tunables of the post chain; values are deliberately mild (see docs/art-direction.md). */
export interface PostConfig {
  mode: Exclude<PostMode, 'none'>;
  /** Screen-space ambient occlusion (N8AO), `full` only. */
  ao: { radius: number; distanceFalloff: number; intensity: number; color: number } | null;
  /** Bloom, `full` only. */
  bloom: { intensity: number; threshold: number; smoothing: number } | null;
  /** Warm colour grade: linear RGB multiplier applied before tone mapping, `full` only. */
  warm: readonly [number, number, number] | null;
  /** Split-tone / contrast / saturation grade merged into the warm effect, `full` only. */
  grade: {
    /** Linear RGB multiplier applied to the shadows (cool teal-blue). */
    shadowTint: readonly [number, number, number];
    /** Power-curve contrast around mid grey (1 = none). */
    contrast: number;
    /** Saturation multiplier (1 = none). */
    saturation: number;
  } | null;
  /** Vignette, `full` only. */
  vignette: { offset: number; darkness: number } | null;
}

/** Post-processing parameters per mode (single source for the pipeline and its tests). */
export const POST_CONFIGS: Readonly<Record<Exclude<PostMode, 'none'>, PostConfig>> = {
  full: {
    mode: 'full',
    ao: { radius: 1.1, distanceFalloff: 1.0, intensity: 1.5, color: 0x2a1c5e },
    bloom: { intensity: 0.38, threshold: 0.92, smoothing: 0.25 },
    warm: [1.02, 1.0, 0.98],
    grade: { shadowTint: [0.95, 0.96, 1.1], contrast: 1.06, saturation: 1.16 },
    vignette: { offset: 0.3, darkness: 0.22 },
  },
  basic: { mode: 'basic', ao: null, bloom: null, warm: null, grade: null, vignette: null },
};

/** Returns the post chain for a tier, or null when the tier renders straight to the canvas. */
export function postConfigForTier(tier: QualityTier): PostConfig | null {
  const mode = tierProfile(tier).post;
  return mode === 'none' ? null : POST_CONFIGS[mode];
}
