import type { ServerMessage } from '@snails/protocol';

/** How far the simulation clock must run back to count as a new match (about a second). */
const RESTART_TICKS = 60;

/**
 * Tells a rematch from a reconnect: on the same map both begin with an identical `matchStarted`.
 * A rematch shows up as a match that has ended, or, on a phone that slept through the end, as
 * a simulation clock that has run back to the start.
 */
export class RematchWatch {
  private lastTick = 0;

  /** A fresh scene has been built: its clock starts from here. */
  reset(): void {
    this.lastTick = 0;
  }

  /** Whether the built scene belongs to a finished match and must not be reused. */
  isStale(msg: ServerMessage): boolean {
    if (msg.type !== 'snapshot' && msg.type !== 'terrainHistory' && msg.type !== 'eventBatch')
      return false;
    const restarted = msg.tick + RESTART_TICKS < this.lastTick;
    this.lastTick = msg.tick;
    return restarted;
  }

  /** Whether this message ends the match. */
  ends(msg: ServerMessage): boolean {
    return msg.type === 'eventBatch' && msg.events.some((e) => e.type === 'matchEnded');
  }
}
