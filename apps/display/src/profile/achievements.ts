import { addTally, type LifetimeStats, type MatchTally, type Profile } from './model';

/** What an achievement looks at. */
export interface Facts {
  /** Lifetime numbers including the match in hand. */
  total: LifetimeStats;
  /** The match in hand. */
  match: MatchTally;
  /** Trial stars earned in all, and trials cleared. */
  stars: number;
  cleared: number;
}

/** One achievement. */
export interface Achievement {
  id: string;
  name: string;
  blurb: string;
  earned: (f: Facts) => boolean;
}

const a = (
  id: string,
  name: string,
  blurb: string,
  earned: (f: Facts) => boolean,
): Achievement => ({ id, name, blurb, earned });

/** Every achievement, roughly easiest first. */
export const ACHIEVEMENTS: readonly Achievement[] = [
  a('first-shot', 'Loud Neighbour', 'Fire your first shot', (f) => f.match.shots > 0),
  a('first-match', 'Out of Your Shell', 'Finish a match', (f) => f.total.matches >= 1),
  a('first-win', 'Slime Time', 'Win a match', (f) => f.total.wins >= 1),
  a('five-wins', 'Top Mollusc', 'Win 5 matches', (f) => f.total.wins >= 5),
  a('twenty-wins', 'Escargot Emperor', 'Win 20 matches', (f) => f.total.wins >= 20),
  a('ten-matches', 'Regular at the Lettuce', 'Finish 10 matches', (f) => f.total.matches >= 10),
  a('damage-500', 'Shell Shock', 'Deal 500 damage', (f) => f.total.damage >= 500),
  a('damage-5000', 'Garden Menace', 'Deal 5,000 damage', (f) => f.total.damage >= 5000),
  a('big-hit', 'Ouch Factor', 'Deal 75 damage in one turn', (f) => f.match.bestShot >= 75),
  a('kill', 'First Shell Cracked', 'Retire an enemy snail', (f) => f.total.kills >= 1),
  a('kills-50', 'Snail Fail Factory', 'Retire 50 enemy snails', (f) => f.total.kills >= 50),
  a('triple', 'Three Shell Monte', 'Retire 3 snails in one match', (f) => f.match.kills >= 3),
  a('dunk', 'Pond Life', 'Drown an enemy snail', (f) => f.total.drownings >= 1),
  a('dunk-20', 'Lifeguard Off Duty', 'Drown 20 enemy snails', (f) => f.total.drownings >= 20),
  a('glug', 'Forgot the Armbands', 'Drown one of your own', (f) => f.total.ownDrownings >= 1),
  a('long', 'Postal Service', 'Hit from 20 m away', (f) => f.total.longestShot >= 20),
  a('longer', 'Air Mail', 'Hit from 35 m away', (f) => f.total.longestShot >= 35),
  a('own-goal', 'Self-Basting', 'Lose 50 health to your own shot', (f) => f.match.selfDamage >= 50),
  a(
    'clean',
    'Immaculate Slime',
    'Win without hurting your own side',
    (f) => f.match.won && f.match.selfDamage + f.match.friendlyDamage === 0,
  ),
  a('crates', 'Unboxing Video', 'Collect 10 crates', (f) => f.total.crates >= 10),
  a('marathon', 'Marathon Gastropod', 'Crawl 40 m in one match', (f) => f.match.distance >= 40),
  a(
    'arsenal',
    'Tool Shed Tourist',
    'Fire 8 different weapons',
    (f) => Object.keys(f.total.weapons).length >= 8,
  ),
  a('trial-1', 'Homework Done', 'Clear a trial', (f) => f.cleared >= 1),
  a('stars-30', 'Star Gazer', 'Earn 30 trial stars', (f) => f.stars >= 30),
  a('stars-60', 'Snail of Distinction', 'Earn 60 trial stars', (f) => f.stars >= 60),
];

/** The achievements newly earned, and the profile that records them. */
export function award(
  profile: Profile,
  match: MatchTally,
  stars: number,
  cleared: number,
): { profile: Profile; fresh: Achievement[] } {
  const facts: Facts = { total: addTally(profile.stats, match), match, stars, cleared };
  const fresh = ACHIEVEMENTS.filter((x) => !profile.unlocked.includes(x.id) && x.earned(facts));
  if (fresh.length === 0) return { profile, fresh };
  return {
    profile: { ...profile, unlocked: [...profile.unlocked, ...fresh.map((x) => x.id)] },
    fresh,
  };
}
