import { describe, expect, it } from 'vitest';
import type { WireTeamEntry } from '@snails/protocol';
import { scoutReport, type ScoutInput } from './scout-report';

const entries: Record<string, WireTeamEntry> = {
  a: { id: 'a', flags: ['seeOpponentResearch'] },
  b: {
    id: 'b',
    research: {
      calcium: 0,
      queue: ['two'],
      active: { techId: 'one', turnsLeft: 1, paid: 0 },
      damageCalciumThisTurn: 0,
      roundsSinceDamage: 0,
    },
  },
};
const input = (myTeam: string): ScoutInput => ({
  myTeam,
  teams: new Map(['a', 'b'].map((id) => [id, { name: id.toUpperCase(), colour: '#000000' }])),
  entry: (id) => entries[id],
  inventory: () => ({ stock: { salt: 2, spent: 0, locked: 3 }, locked: { locked: 't' } }),
  techName: (id) => `tech ${id}`,
  weaponName: (id) => `weapon ${id}`,
});

describe('scout report', () => {
  it("lists each rival's usable limited ammo and plans", () => {
    expect(scoutReport(input('a'))).toEqual([
      {
        name: 'B',
        colour: '#000000',
        ammo: [{ weaponId: 'salt', name: 'weapon salt', left: 2 }],
        now: 'tech one',
        next: 'tech two',
      },
    ]);
  });

  it('is nothing without Scouting Mist', () => {
    expect(scoutReport(input('b'))).toBeNull();
  });
});
