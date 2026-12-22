import { BAR_WIDTH } from './snail/label-assets.js';
import { LABEL_BAR_HALF_H, PLATE_H, PLATE_W, plateScaleFor } from './snail/labels.js';

/** Label bounding box in metres relative to the bar group origin, in the camera plane. */
export interface LabelExtent {
  cx: number;
  cy: number;
  w: number;
  h: number;
}

/** Pip left edge (m, label scale 1): pip centre -BAR_WIDTH/2 - 0.36 minus its outline radius (0.27 x 1.34). */
const LEFT = -BAR_WIDTH / 2 - 0.36 - 0.37;
/** Extra height of the bouncing arrow above the name plate of the active snail. */
const ARROW_H = 0.55;
/** Halo right edge: half bar plus the 0.17 halo margin. */
const RIGHT = BAR_WIDTH / 2 + 0.17;
/** Safety margin around the rendered extent (fraction of each side). */
const MARGIN = 0.06;

/**
 * Rendered extent of a snail's label stack (pip + bar + frame + halo, plus the name plate when
 * shown) at label scale `f`, padded slightly, matching the geometry in snail/labels.ts.
 */
export function labelExtent(f: number, plate: boolean): LabelExtent {
  let l = LEFT * f;
  let r = RIGHT * f;
  const b = -LABEL_BAR_HALF_H * f;
  let t = LABEL_BAR_HALF_H * f;
  if (plate) {
    const p = plateScaleFor(f);
    l = Math.min(l, (-PLATE_W / 2) * p);
    r = Math.max(r, (PLATE_W / 2) * p);
    t = (LABEL_BAR_HALF_H + 0.05) * f + PLATE_H * p + ARROW_H * f;
  }
  const mw = (r - l) * MARGIN;
  const mh = (t - b) * MARGIN;
  l -= mw;
  r += mw;
  t += mh;
  const bb = b - mh;
  return { cx: (l + r) / 2, cy: (bb + t) / 2, w: r - l, h: t - bb };
}
