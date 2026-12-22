import { describe, expect, it } from 'vitest';
import { trials } from '@snails/content-base';
import type { TrialState } from '@snails/protocol';
import { isUnlocked, loadProgress, record, saveProgress } from './progress';

const def = trials[0]!;
const won = (stars: number, n: number): TrialState => ({
  type: 'trialState',
  trialId: def.id,
  status: 'won',
  stars,
  shots: n,
  turns: n,
  health: n,
  targets: 1,
  targetsLeft: 0,
});

describe('trial progress', () => {
  it('keeps the best result and unlocks the next trial', () => {
    expect(isUnlocked(trials, {}, 0)).toBe(true);
    expect(isUnlocked(trials, {}, 1)).toBe(false);
    const p = record({}, def, won(2, 3));
    expect(isUnlocked(trials, p, 1)).toBe(true);
    expect(record(p, def, won(1, 1))).toBe(p);
    expect(record(p, def, won(3, 1))[def.id]?.stars).toBe(3);
  });

  it('round-trips and survives rubbish', () => {
    const data = new Map<string, string>();
    const store = {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
    };
    saveProgress(store, { a: { stars: 2, score: 4 } });
    expect(loadProgress(store)).toEqual({ a: { stars: 2, score: 4 } });
    data.forEach((_, k) => data.set(k, '{{'));
    expect(loadProgress(store)).toEqual({});
  });
});
