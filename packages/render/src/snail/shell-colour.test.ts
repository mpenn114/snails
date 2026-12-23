import { describe, expect, it } from 'vitest';
import { colorDistance, hexToRgb, LIGHTING, PALETTE, TEAM_COLORS } from '../style/palette.js';
import { TIER_SURFACES } from './shell-tier.js';

/** How much closer to its own team than to any other a shell must stay (CIE76). */
const MARGIN = 9;

/** Light colour multipliers: midday sun, and the low orange light of dusk. */
const LIGHTS = { day: PALETTE.sunLight, dusk: 0xffb27a };

const toLinear = (v: number): number => (v / 255) ** 2.2;
const toSrgb = (v: number): number => Math.round(255 * Math.min(1, v) ** (1 / 2.2));
const pack = (c: number[]): number => (toSrgb(c[0]!) << 16) | (toSrgb(c[1]!) << 8) | toSrgb(c[2]!);
const linear = (hex: number): number[] => hexToRgb(hex).map(toLinear);

/** A surface colour under a light (both multiply in linear space). */
const lit = (hex: number, light: number, brightness = 1): number =>
  pack(linear(hex).map((v, i) => v * brightness * linear(light)[i]!));

/** The average colour of a team's shell wearing a tier (-1 = plain). */
function shell(team: number, tier: number): number {
  const t = TIER_SURFACES[tier];
  if (!t) return team;
  const over = linear(t.overlay);
  return pack(linear(team).map((v, i) => v * (1 - t.cover) + over[i]! * t.cover));
}

describe('shell tiers keep the team colour', () => {
  it('covers little of the shell with anything else', () => {
    for (const t of TIER_SURFACES) expect(t.cover).toBeLessThanOrEqual(0.2);
    expect(LIGHTING.sunColor).toBe(PALETTE.sunLight);
  });

  for (const [when, light] of Object.entries(LIGHTS))
    it(`every team in every tier reads as itself at ${when}`, () => {
      for (const [i, team] of TEAM_COLORS.entries())
        for (const tier of [-1, 0, 1, 2, 3])
          for (const side of [-1, 1]) {
            const brightness = 1 + side * (TIER_SURFACES[tier]?.shade ?? 0);
            const seen = lit(shell(team, tier), light, brightness);
            const own = colorDistance(seen, lit(team, light));
            for (const [j, other] of TEAM_COLORS.entries())
              if (j !== i)
                expect(
                  colorDistance(seen, lit(other, light)) - own,
                  `team ${i} tier ${tier} looks like team ${j}`,
                ).toBeGreaterThan(MARGIN);
          }
    });
});
