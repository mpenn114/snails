import type { Action } from './bindings';

/** Things the player can do that a hint waits for. */
export type Deed = 'aim' | 'fire' | 'move' | 'weapon';

/** One first-time hint. */
export interface Hint {
  id: Deed;
  title: string;
  /** Markup with `<kbd>` key caps. */
  body: string;
}

/** The part of the weapon hint that only makes sense with research on. */
export const RESEARCH_TIP = ' <kbd>Tab</kbd> opens research.';

/** The hints in the order a first turn needs them. */
export const HINTS: readonly Hint[] = [
  {
    id: 'aim',
    title: 'Take aim',
    body: '<kbd>Right-click</kbd> or <kbd>V</kbd> (<kbd>LT</kbd>) to aim, then move the mouse or right stick.',
  },
  {
    id: 'fire',
    title: 'Charge and let go',
    body: '<kbd>Wheel</kbd> or d-pad sets power, <kbd>click</kbd> or <kbd>RT</kbd> fires. Or hold <kbd>F</kbd>.',
  },
  {
    id: 'move',
    title: 'Get to a better spot',
    body: '<kbd>A</kbd><kbd>D</kbd> turns and crawls, <kbd>Space</kbd> hops.',
  },
  {
    id: 'weapon',
    title: 'Try another weapon',
    body:
      '<kbd>1</kbd>&ndash;<kbd>9</kbd>, <kbd>Q</kbd><kbd>E</kbd> or the bumpers.' + RESEARCH_TIP,
  },
];

/** Which deed an input action counts as, if any. */
export function deedOf(a: Action): Deed | null {
  if (a === 'aimUp' || a === 'aimDown' || a === 'aimMode') return 'aim';
  if (a === 'fire' || a === 'shoot') return 'fire';
  if (
    a === 'forward' ||
    a === 'back' ||
    a === 'turnLeft' ||
    a === 'turnRight' ||
    a === 'jump' ||
    a === 'backflip'
  )
    return 'move';
  if (a === 'weaponNext' || a === 'weaponPrev' || a.startsWith('slot')) return 'weapon';
  return null;
}

const KEY = 'snails.coach.v1';

/** Remembers which hints the player has already acted on. */
export interface Coach {
  /** The hint to show now, or null when all are done. */
  current(): Hint | null;
  did(deed: Deed | null): void;
}

/**
 * Creates the coach.
 * @param store persistence (may be unavailable)
 */
export function createCoach(store: Pick<Storage, 'getItem' | 'setItem'> | undefined): Coach {
  let done = new Set<string>();
  try {
    done = new Set((store?.getItem(KEY) ?? '').split(',').filter(Boolean));
  } catch {
    // Storage is a convenience only.
  }
  return {
    current: () => HINTS.find((h) => !done.has(h.id)) ?? null,
    did(deed) {
      // Only the hint on screen is ticked off, so each one is seen.
      if (!deed || this.current()?.id !== deed) return;
      done.add(deed);
      try {
        store?.setItem(KEY, [...done].join(','));
      } catch {
        // Private mode or full storage.
      }
    },
  };
}
