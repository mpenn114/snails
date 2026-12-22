/** Polyphony limiter: keeps at most `cap` sounds alive, stealing the least important. */

/** One live sound. */
export interface Playing {
  priority: number;
  /** Context time it goes silent. */
  end: number;
  /** Cuts the sound off quickly. */
  kill(): void;
}

/** The limiter. */
export interface VoicePool {
  /** True when a sound of this priority may start now (killing another if needed). */
  admit(priority: number, now: number): boolean;
  add(p: Playing): void;
  /** Sounds still alive at `now`. */
  count(now: number): number;
  clear(): void;
}

/**
 * Creates a pool.
 * @param cap maximum simultaneous sounds
 */
export function createVoicePool(cap: number): VoicePool {
  let live: Playing[] = [];
  const prune = (now: number): void => {
    live = live.filter((p) => p.end > now);
  };
  return {
    admit(priority, now) {
      prune(now);
      if (live.length < cap) return true;
      const victim = live.reduce((a, b) => (b.priority < a.priority ? b : a));
      if (victim.priority >= priority) return false;
      victim.kill();
      live = live.filter((p) => p !== victim);
      return true;
    },
    add: (p) => void live.push(p),
    count: (now) => (prune(now), live.length),
    clear: () => {
      live.forEach((p) => p.kill());
      live = [];
    },
  };
}
