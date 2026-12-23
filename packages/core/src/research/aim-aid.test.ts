import { describe, expect, it } from 'vitest';
import { AIM_SIGHT_METRES, aimAidFor, limitAimHint } from './aim-aid.js';

const tech = (id: string, flag: string) => ({
  id,
  effects: [{ type: 'setFlag', flag }],
});
const techs = [tech('optics', 'fullAimPreview'), tech('oracle', 'oraclePreview')];

describe('aim aids are earned', () => {
  it('gives nothing without the tech, a stretch with optics, all with the oracle', () => {
    expect(aimAidFor(undefined, techs)).toBe('none');
    expect(aimAidFor(['optics'], techs)).toBe('sight');
    expect(aimAidFor(['optics', 'oracle'], techs)).toBe('full');
  });

  it('limits the drawn hint accordingly', () => {
    const hint = { angle: 1 };
    expect(limitAimHint('none', hint)).toBeNull();
    expect(limitAimHint('sight', hint)).toEqual({ angle: 1, maxLength: AIM_SIGHT_METRES });
    expect(limitAimHint('full', hint)).toBe(hint);
  });
});
