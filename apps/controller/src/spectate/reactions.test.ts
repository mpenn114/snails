import { describe, expect, it } from 'vitest';
import { scoreLine } from './reactions';

describe('score line', () => {
  const me = { playerId: 'p', name: 'P', teamId: 'A', points: 4, streak: 2, call: 'hit' as const };

  it('tells whether the call was right', () => {
    expect(scoreLine({ type: 'predictionResult', outcome: 'hit', standings: [me] }, 'p')).toBe(
      'Called it! 4 pts, 2 in a row',
    );
    expect(scoreLine({ type: 'predictionResult', outcome: 'miss', standings: [me] }, 'p')).toBe(
      'Not this time. 4 pts, 2 in a row',
    );
    expect(scoreLine({ type: 'predictionResult', outcome: 'hit', standings: [] }, 'p')).toBeNull();
  });
});
