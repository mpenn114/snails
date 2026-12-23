/** Highest render resolution on a phone, in device pixels per CSS pixel. */
export const PHONE_PIXEL_RATIO_CAP = 1.75;

/**
 * Renderer pixel ratio of the phone view. Unlike the tier table (tuned for slow laptops) the top
 * rung renders at the screen's own resolution up to {@link PHONE_PIXEL_RATIO_CAP}, so it is not
 * upscaled and blurry; the quality governor's `scale` lowers it on phones that cannot keep up.
 */
export function phonePixelRatio(devicePixelRatio: number, scale: number): number {
  return Math.min(devicePixelRatio, PHONE_PIXEL_RATIO_CAP) * scale;
}
