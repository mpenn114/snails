/** What one match contributed, counted over the people playing (never the CPU teams). */
export interface MatchTally {
  won: boolean;
  ended: boolean;
  damage: number;
  selfDamage: number;
  friendlyDamage: number;
  kills: number;
  drownings: number;
  ownDrownings: number;
  crates: number;
  shots: number;
  hits: number;
  bestShot: number;
  longestShot: number;
  distance: number;
  /** Times each weapon was fired. */
  weapons: Readonly<Record<string, number>>;
}

/** Lifetime numbers. */
export interface LifetimeStats {
  matches: number;
  wins: number;
  damage: number;
  kills: number;
  drownings: number;
  ownDrownings: number;
  crates: number;
  longestShot: number;
  weapons: Record<string, number>;
}

/** Everything kept on this computer. */
export interface Profile {
  stats: LifetimeStats;
  /** Ids of earned achievements. */
  unlocked: string[];
}

/** A tally with nothing in it. */
export const emptyTally = (): MatchTally => ({
  won: false,
  ended: false,
  damage: 0,
  selfDamage: 0,
  friendlyDamage: 0,
  kills: 0,
  drownings: 0,
  ownDrownings: 0,
  crates: 0,
  shots: 0,
  hits: 0,
  bestShot: 0,
  longestShot: 0,
  distance: 0,
  weapons: {},
});

/** A brand new profile. */
export const emptyProfile = (): Profile => ({
  stats: {
    matches: 0,
    wins: 0,
    damage: 0,
    kills: 0,
    drownings: 0,
    ownDrownings: 0,
    crates: 0,
    longestShot: 0,
    weapons: {},
  },
  unlocked: [],
});

/** Lifetime numbers including a match (finished or still running). */
export function addTally(s: LifetimeStats, t: MatchTally): LifetimeStats {
  const weapons = { ...s.weapons };
  for (const [id, n] of Object.entries(t.weapons)) weapons[id] = (weapons[id] ?? 0) + n;
  return {
    matches: s.matches + (t.ended ? 1 : 0),
    wins: s.wins + (t.won ? 1 : 0),
    damage: s.damage + t.damage,
    kills: s.kills + t.kills,
    drownings: s.drownings + t.drownings,
    ownDrownings: s.ownDrownings + t.ownDrownings,
    crates: s.crates + t.crates,
    longestShot: Math.max(s.longestShot, t.longestShot),
    weapons,
  };
}

/** The most fired weapon (undefined before the first shot). */
export function favouriteWeapon(s: LifetimeStats): string | undefined {
  return Object.entries(s.weapons).sort((a, b) => b[1] - a[1])[0]?.[0];
}
