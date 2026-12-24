/** One thing a first-time player is shown how to do. */
export type CoachStep = 'move' | 'aim' | 'look' | 'power' | 'fire';

/** The steps in order. */
export const COACH_STEPS: readonly CoachStep[] = ['move', 'aim', 'look', 'power', 'fire'];

/** One short line per step. */
export const COACH_LINES: Readonly<Record<CoachStep, string>> = {
  move: 'Drag here to walk',
  aim: 'Now tap Aim',
  look: 'Drag the screen to look around',
  power: 'Slide up or down for power',
  fire: 'Tap Fire',
};

/** How many of a player's turns are coached. */
export const COACH_TURNS = 2;
const KEY = 'snails.coach';

/** Where progress is remembered (per phone). */
export type CoachStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** A player's progress through the coaching. */
export interface CoachProgress {
  /** Turns coached so far. */
  turns: number;
  done: readonly CoachStep[];
}

/** Nothing shown yet. */
export const freshCoach = (): CoachProgress => ({ turns: 0, done: [] });

/** Everything done, or skipped. */
export const skippedCoach = (): CoachProgress => ({ turns: COACH_TURNS, done: COACH_STEPS });

/** Marks a step done; firing means the whole sequence has been managed. */
export function completeStep(p: CoachProgress, step: CoachStep): CoachProgress {
  if (p.done.includes(step)) return p;
  return { ...p, done: step === 'fire' ? COACH_STEPS : [...p.done, step] };
}

/**
 * The step to show now, or null when there is nothing left. The steps done while aiming need
 * the aim up, so it asks for Aim again if the player has left it.
 */
export function currentStep(p: CoachProgress, aiming: boolean): CoachStep | null {
  const left = COACH_STEPS.filter((s) => !p.done.includes(s));
  // Someone who went straight to aiming is not sent back to walking first.
  if (aiming) return left.find((s) => s !== 'move' && s !== 'aim') ?? null;
  const next = left[0];
  if (!next) return null;
  return next === 'move' || next === 'aim' ? next : 'aim';
}

/**
 * Whether to coach at all: never in automated browsers unless asked.
 * @param search `location.search` (`tutorial=0` off, `tutorial=1` on)
 * @param webdriver `navigator.webdriver`
 */
export function coachWanted(search: string, webdriver: boolean): boolean {
  const p = new URLSearchParams(search).get('tutorial');
  return p === '1' || (p !== '0' && !webdriver);
}

/** Reads progress; unreadable storage counts as finished, so nobody is nagged. */
export function loadCoach(storage: CoachStorage | null): CoachProgress {
  try {
    const raw = storage?.getItem(KEY);
    if (!raw) return storage ? freshCoach() : skippedCoach();
    const v = JSON.parse(raw) as Partial<CoachProgress>;
    const done = COACH_STEPS.filter((s) => v.done?.includes(s));
    return { turns: Number(v.turns) || 0, done };
  } catch {
    return skippedCoach();
  }
}

/** Stores progress (`null` forgets it, so it is shown again); failures are ignored. */
export function saveCoach(storage: CoachStorage | null, p: CoachProgress | null): void {
  try {
    if (p) storage?.setItem(KEY, JSON.stringify(p));
    else storage?.removeItem(KEY);
  } catch {
    // Private browsing: the coaching simply shows again next time.
  }
}
