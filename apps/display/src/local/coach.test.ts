import { describe, expect, it } from 'vitest';
import { HINTS, createCoach, deedOf } from './coach';

describe('first-time coach', () => {
  it('walks through the hints in order and remembers', () => {
    const data = new Map<string, string>();
    const store = {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
    };
    const coach = createCoach(store);
    coach.did('fire');
    expect(coach.current()?.id).toBe('aim');
    for (const h of HINTS) coach.did(h.id);
    expect(coach.current()).toBeNull();
    expect(createCoach(store).current()).toBeNull();
  });
  it('maps actions to deeds', () => {
    expect([deedOf('slot3'), deedOf('jump'), deedOf('menu')]).toEqual(['weapon', 'move', null]);
  });
});
