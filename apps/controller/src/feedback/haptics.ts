import type { Cue } from './cues';

/** Vibration patterns in ms (on/off alternating) per cue kind. */
export const HAPTIC_PATTERNS: Readonly<Record<Cue['kind'], number[]>> = {
  turnStart: [80, 60, 80, 60, 160],
  fire: [40],
  damage: [120, 40, 60],
  explosion: [200],
  tick: [15],
  select: [8],
  click: [6],
  crate: [30, 40, 30],
  research: [40, 50, 40, 50, 90],
  victory: [80, 60, 80, 60, 80, 60, 240],
  defeat: [240],
};

/** Environment for haptics (injectable). */
export interface HapticsEnv {
  /** `navigator.vibrate`, absent on iOS and desktop. */
  vibrate?: (pattern: number[]) => boolean;
  /** Whether `prefers-reduced-motion: reduce` is set. */
  reducedMotion: () => boolean;
}

/** Plays a vibration for own cues; returns true if one was issued. Never throws. */
export function playHaptic(cue: Cue, env: HapticsEnv): boolean {
  if (!cue.own || !env.vibrate) return false;
  try {
    if (env.reducedMotion()) return false;
    return env.vibrate(HAPTIC_PATTERNS[cue.kind]);
  } catch {
    return false;
  }
}

/** Builds the browser environment, feature-detected. */
export function browserHapticsEnv(nav: Navigator, win: Window): HapticsEnv {
  const v = (nav as Navigator & { vibrate?: (p: number[]) => boolean }).vibrate;
  return {
    vibrate: typeof v === 'function' ? (p) => v.call(nav, p) : undefined,
    reducedMotion: () => win.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false,
  };
}

/** Short buzzes for the player's own touches and moments that have no server cue. */
export const BUZZ = {
  /** A button went down under the thumb. */
  press: [10],
  /** Holding Jump turned into a backflip. */
  flip: [25, 30, 25],
  /** The shot is away: time to hide. */
  retreat: [30, 40, 30, 40, 30],
} as const;

/** Vibrates for one of {@link BUZZ} where the device can; silent otherwise. */
export function buzz(kind: keyof typeof BUZZ, env?: HapticsEnv): void {
  if (!env && typeof window === 'undefined') return;
  const e = env ?? browserHapticsEnv(navigator, window);
  try {
    if (!e.reducedMotion()) e.vibrate?.([...BUZZ[kind]]);
  } catch {
    // Vibration is a nicety; a refusing browser must not break input.
  }
}
