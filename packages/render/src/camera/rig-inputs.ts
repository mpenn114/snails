import type { Point3 } from './camera-pose.js';

/** Scripted shot for cinematic mode. */
export type CinematicShot =
  | { kind: 'orbit'; center: Point3; distance: number; pitch: number; rate: number }
  | {
      kind: 'overview';
      rate: number;
      /** Horizontal span (m) to fit; default: the bounds. */ extent?: number;
    };

/** Input deltas for free mode (already scaled by the caller: radians, metres, log-zoom). */
export interface FreeCameraInput {
  /** x = yaw delta, y = pitch delta (radians). */
  orbitDelta?: { x: number; y: number };
  /** x = right, y = forward along the ground (metres). */
  panDelta?: { x: number; y: number };
  /** Positive zooms out; distance is scaled by exp(zoomDelta). */
  zoomDelta?: number;
}
