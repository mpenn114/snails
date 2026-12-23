import type { GameState, Snail } from '../state/types.js';

/**
 * Whether move input counts for a snail right now: it is the active snail (or no turn is running,
 * as in unit set-ups) and the turn is not waiting on a shot or settling.
 */
export function isControllable(state: GameState, snail: Snail): boolean {
  const { activeSnailId, phase } = state.turn;
  if (activeSnailId !== null && activeSnailId !== snail.id) return false;
  return phase !== 'fire' && phase !== 'resolve' && phase !== 'settle';
}

/** Drops the standing input of a snail nobody controls, so it cannot crawl or spin on. */
export function clearIntent(snail: Snail): void {
  const i = snail.moveIntent;
  if (!i) return;
  if (i.direction === 0 && !i.turn && !i.jumpRequested && !i.backflipRequested) return;
  snail.moveIntent = { direction: 0, turn: 0, jumpRequested: false };
}
