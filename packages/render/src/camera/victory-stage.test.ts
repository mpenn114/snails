import { describe, expect, it } from 'vitest';
import { onStage } from './victory-stage.js';

describe('the victory stage', () => {
  const eye = { x: 0, z: 0 };
  const hero = { x: 10, z: 0 };
  it('clears what stands round the winner, in front of it and behind its head', () => {
    for (const p of [
      { x: 11, z: 1.5 },
      { x: 6, z: 1 },
      { x: 16, z: -1 },
    ])
      expect(onStage(p, eye, hero)).toBe(true);
  });
  it('leaves the rest of the garden alone', () => {
    for (const p of [
      { x: 10, z: 4 },
      { x: 25, z: 0 },
      { x: -3, z: 0 },
    ])
      expect(onStage(p, eye, hero)).toBe(false);
  });
});
