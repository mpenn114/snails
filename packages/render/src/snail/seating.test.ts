import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { GLYPH_OUTLINES, TEAM_GLYPHS, teamSlot } from '../style/team-glyphs.js';
import { PIP_SHAPE_COUNT } from './label-assets.js';
import { computeSeat, surfaceSampler } from './seating.js';

describe('seating', () => {
  const flat = surfaceSampler((p) => p.y <= 0);
  const still = new THREE.Quaternion();
  it('drops a hovering snail onto the ground', () => {
    const s = computeSeat(flat, { x: 0, y: 0.3, z: 0 }, 0, still, 1.25);
    expect(s.lift).toBeCloseTo(-0.3, 1);
    expect(Math.abs(s.tail)).toBeLessThan(0.02);
  });
  it('bends the foot down over a crest', () => {
    const crest = surfaceSampler((p) => p.y <= -0.3 * Math.abs(p.x));
    const s = computeSeat(crest, { x: 0, y: 0, z: 0 }, 0, still, 1.25);
    expect(s.tail).toBeLessThan(-0.1);
    expect(s.nose).toBeLessThan(-0.1);
  });
  it('stays put without ground', () => {
    expect(computeSeat(() => null, { x: 0, y: 0, z: 0 }, 0, still, 1).lift).toBe(0);
  });
});

describe('team glyphs', () => {
  it('give one outline per HUD glyph and one pip each', () => {
    expect(GLYPH_OUTLINES).toHaveLength(TEAM_GLYPHS.length);
    expect(PIP_SHAPE_COUNT).toBe(TEAM_GLYPHS.length);
  });
  it('follow the team colour, not the join order', () => {
    expect(teamSlot(0xffd21f, 0)).toBe(2);
    expect(teamSlot(0x123456, 5)).toBe(5);
  });
});
