import type { ShotKind } from './director.js';

/** How far each shot may swing its yaw to find a clear view (chase and aim keep their side). */
export const TURN: Partial<Record<ShotKind, number>> = {
  aim: 0.4,
  chase: 0.4,
  follow: 0.8,
  replay: 0.8,
  impact: 0.8,
  intro: Math.PI,
  reaction: Math.PI,
  drown: Math.PI,
  crate: Math.PI,
  victory: Math.PI,
};
