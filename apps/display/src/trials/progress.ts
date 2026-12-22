import type { TrialDefinition } from '@snails/core';
import type { TrialState } from '@snails/protocol';

/** The best result of one trial: stars, and the par metric value that earned them. */
export interface Best {
  stars: number;
  score: number;
}

/** Progress by trial id (daily challenges included under their dated id). */
export type Progress = Readonly<Record<string, Best>>;

const KEY = 'snails.trials.v1';

/** Where progress is kept. */
export type Store = Pick<Storage, 'getItem' | 'setItem'>;

/** Reads saved progress; anything unreadable counts as none. */
export function loadProgress(store: Store | undefined): Progress {
  try {
    const raw: unknown = JSON.parse(store?.getItem(KEY) ?? '{}');
    if (typeof raw !== 'object' || raw === null) return {};
    return Object.fromEntries(
      Object.entries(raw).filter(
        ([, v]) =>
          typeof (v as Best | null)?.stars === 'number' && typeof (v as Best).score === 'number',
      ),
    ) as Progress;
  } catch {
    return {};
  }
}

/** Saves progress; storage failures are ignored (it is a convenience). */
export function saveProgress(store: Store | undefined, progress: Progress): void {
  try {
    store?.setItem(KEY, JSON.stringify(progress));
  } catch {
    // Private mode or full storage.
  }
}

/** The par metric value of a finished trial. */
export function scoreOf(def: TrialDefinition, s: Pick<TrialState, 'shots' | 'turns' | 'health'>) {
  return s[def.par.metric];
}

/** Progress after a win: more stars wins; equal stars keeps the better score. */
export function record(progress: Progress, def: TrialDefinition, s: TrialState): Progress {
  if (s.status !== 'won') return progress;
  const score = scoreOf(def, s);
  const old = progress[def.id];
  const better =
    def.par.metric === 'health' ? score > (old?.score ?? -1) : score < (old?.score ?? 1e9);
  if (old && (s.stars < old.stars || (s.stars === old.stars && !better))) return progress;
  return { ...progress, [def.id]: { stars: s.stars, score } };
}

/** A trial opens once the one before it has been cleared. */
export function isUnlocked(
  list: readonly TrialDefinition[],
  progress: Progress,
  index: number,
): boolean {
  if (index <= 0) return true;
  const before = list[index - 1];
  return before !== undefined && (progress[before.id]?.stars ?? 0) > 0;
}
