import type { TrialInput } from '@snails/core';

/** Middle line of the standard 14 m wide arena. */
export const MID = 7;

/** An island strip `length` m long whose surface follows `inner` between the two shores. */
export function island(length: number, inner: [number, number][]): TrialInput['arena'] {
  const first = inner[0]?.[1] ?? 3;
  const last = inner[inner.length - 1]?.[1] ?? 3;
  return {
    length,
    profile: [[0, -2.5], [2, first], ...inner, [length - 2, last], [length, -2.5]],
  };
}

/** A spot on the middle line. */
export const at = (x: number, z = MID): { x: number; z: number } => ({ x, z });

type Spec = Omit<TrialInput, 'seed' | 'maxTurns' | 'par'> & {
  /** Three-star ceiling in shots (or a full par). */
  par?: number | TrialInput['par'];
  maxTurns?: number;
};

/** Fills the boring parts of a trial: a shot par of `n` / `n + 1` and a turn budget. */
export function trial(spec: Spec): TrialInput {
  const par =
    typeof spec.par === 'object'
      ? spec.par
      : { metric: 'shots' as const, three: spec.par ?? 1, two: (spec.par ?? 1) + 1 };
  const maxTurns = spec.maxTurns ?? (par.metric === 'health' ? 12 : par.two + 2);
  const seed = [...spec.id].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);
  return { ...spec, seed, par, maxTurns };
}
