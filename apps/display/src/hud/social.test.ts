import { describe, expect, it } from 'vitest';
import { fortuneAward } from './social';

const row = (playerId: string, points: number) => ({
  playerId,
  name: playerId,
  teamId: 'A',
  points,
  streak: 0,
});

describe('fortune teller', () => {
  it('goes to the top scorer, and to nobody at zero', () => {
    expect(fortuneAward([row('a', 2), row('b', 7)])).toMatchObject({ name: 'b', value: '7 pts' });
    expect(fortuneAward([row('a', 0)])).toBeNull();
  });
});
