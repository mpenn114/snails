import { describe, expect, it } from 'vitest';
import {
  coachWanted,
  completeStep,
  currentStep,
  freshCoach,
  loadCoach,
  saveCoach,
  skippedCoach,
  type CoachStorage,
} from './coach-steps';

const memory = (): CoachStorage => {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
  };
};

describe('coaching', () => {
  it('walks move, aim, look, power, fire', () => {
    let p = freshCoach();
    expect(currentStep(p, false)).toBe('move');
    p = completeStep(p, 'move');
    expect(currentStep(p, false)).toBe('aim');
    p = completeStep(p, 'aim');
    expect(currentStep(p, true)).toBe('look');
    expect(currentStep(p, false)).toBe('aim');
    p = completeStep(p, 'look');
    expect(currentStep(p, true)).toBe('power');
    expect(currentStep(completeStep(p, 'fire'), true)).toBeNull();
  });

  it('moves on for a player who went straight to aiming', () => {
    expect(currentStep(freshCoach(), true)).toBe('look');
    expect(currentStep(completeStep(freshCoach(), 'look'), true)).toBe('power');
  });

  it('is remembered per phone and can be forgotten', () => {
    const storage = memory();
    saveCoach(storage, skippedCoach());
    expect(currentStep(loadCoach(storage), false)).toBeNull();
    saveCoach(storage, null);
    expect(loadCoach(storage)).toEqual(freshCoach());
    expect(currentStep(loadCoach(null), false)).toBeNull();
  });

  it('stays out of automated browsers unless asked', () => {
    expect(coachWanted('', false)).toBe(true);
    expect(coachWanted('', true)).toBe(false);
    expect(coachWanted('?tutorial=1', true)).toBe(true);
    expect(coachWanted('?tutorial=0', false)).toBe(false);
  });
});
