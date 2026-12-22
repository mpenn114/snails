import { LINES } from './announcer-lines';
import { SITUATIONS } from './tracker-types';
import type { Moment, Situation } from './tracker-types';

/** Picks announcer lines: each situation's lines are all used once before any repeats. */
export class Announcer {
  private readonly bags = new Map<Situation, number[]>();
  private readonly last = new Map<Situation, number>();

  constructor(private readonly random: () => number = Math.random) {}

  /** A line for the situation with `{snail}` filled in. */
  line(situation: Situation, snail = ''): string {
    const lines = LINES[situation];
    let bag = this.bags.get(situation);
    if (!bag || bag.length === 0) {
      bag = lines.map((_, i) => i);
      this.bags.set(situation, bag);
    }
    let at = Math.floor(this.random() * bag.length) % bag.length;
    // Never open a fresh bag with the line that just closed the old one.
    if (bag.length > 1 && bag[at] === this.last.get(situation)) at = (at + 1) % bag.length;
    const index = bag.splice(at, 1)[0] ?? 0;
    this.last.set(situation, index);
    const text = (lines[index] ?? '').replaceAll('{snail}', snail || 'Somebody');
    return text.charAt(0).toUpperCase() + text.slice(1);
  }
}

/** The most important announcement among the moments, or null. */
export function topAnnouncement(
  moments: readonly Moment[],
): Extract<Moment, { type: 'announce' }> | null {
  let best: Extract<Moment, { type: 'announce' }> | null = null;
  for (const m of moments) {
    if (m.type !== 'announce') continue;
    if (!best || SITUATIONS.indexOf(m.situation) > SITUATIONS.indexOf(best.situation)) best = m;
  }
  return best;
}
