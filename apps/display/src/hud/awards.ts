import type { SnailStats } from './tracker-types';

/** One card on the awards screen. */
export interface Award {
  id: string;
  title: string;
  snailId: string;
  name: string;
  teamId: string;
  /** Headline number, ready to print. */
  value: string;
  /** Flavour line. */
  blurb: string;
}

/** Cards shown besides the MVP. */
export const MAX_AWARDS = 7;

interface Rule {
  id: string;
  title: string;
  blurb: string;
  /** Higher wins; 0 or less means nobody qualifies. */
  score: (s: SnailStats) => number;
  value: (s: SnailStats) => string;
}

const accuracy = (s: SnailStats): number => (s.shots >= 2 ? s.hits / s.shots : 0);
const hp = (n: number): string => `${Math.round(n)} dmg`;

const RULES: readonly Rule[] = [
  {
    id: 'damage',
    title: 'Heavy Hitter',
    blurb: 'Most damage dealt',
    score: (s) => s.damageDealt,
    value: (s) => hp(s.damageDealt),
  },
  {
    id: 'kills',
    title: 'Shell Cracker',
    blurb: 'Most snails retired',
    score: (s) => s.kills,
    value: (s) => `${s.kills} ${s.kills === 1 ? 'kill' : 'kills'}`,
  },
  {
    id: 'best',
    title: 'Shot of the Match',
    blurb: 'Biggest single turn',
    score: (s) => s.bestShot,
    value: (s) => hp(s.bestShot),
  },
  {
    id: 'aim',
    title: 'Eagle Eye Stalks',
    blurb: 'Best accuracy',
    score: accuracy,
    value: (s) => `${Math.round(accuracy(s) * 100)}%`,
  },
  {
    id: 'selfown',
    title: 'Own Goal Legend',
    blurb: 'Biggest self-own',
    score: (s) => s.worstSelfOwn,
    value: (s) => hp(s.worstSelfOwn),
  },
  {
    id: 'crawl',
    title: 'Marathon Mollusc',
    blurb: 'Crawled the furthest',
    score: (s) => (s.distance >= 1 ? s.distance : 0),
    value: (s) => `${s.distance.toFixed(1)} m`,
  },
  {
    id: 'diver',
    title: 'Deep Sea Diver',
    blurb: 'Forgot snails cannot swim',
    score: (s) => s.drowned,
    value: () => 'glug glug',
  },
  {
    id: 'sniper',
    title: 'Postcode Sniper',
    blurb: 'Longest damaging shot',
    score: (s) => (s.longestHit >= 8 ? s.longestHit : 0),
    value: (s) => `${Math.round(s.longestHit)} m`,
  },
  {
    id: 'friend',
    title: 'Friendly-ish Fire',
    blurb: 'Hurt their own team the most',
    score: (s) => s.friendlyDamage,
    value: (s) => hp(s.friendlyDamage),
  },
  {
    id: 'bag',
    title: 'Punching Bag',
    blurb: 'Took the most punishment',
    score: (s) => s.damageTaken,
    value: (s) => hp(s.damageTaken),
  },
  {
    id: 'crates',
    title: 'Crate Goblin',
    blurb: 'Hoarded the most crates',
    score: (s) => s.crates,
    value: (s) => `${s.crates} ${s.crates === 1 ? 'crate' : 'crates'}`,
  },
  {
    id: 'peace',
    title: 'Conscientious Objector',
    blurb: 'Never hurt a fly (or a snail)',
    score: (s) => (s.damageDealt === 0 ? 1 : 0),
    value: () => '0 dmg',
  },
];

const merit = (s: SnailStats): number =>
  s.damageDealt + s.kills * 40 - s.selfDamage - s.friendlyDamage;

/** The most valuable snail (null for an empty match). */
export function pickMvp(stats: readonly SnailStats[]): SnailStats | null {
  let best: SnailStats | null = null;
  for (const s of stats) if (!best || merit(s) > merit(best)) best = s;
  return best;
}

/** Awards in a fixed order, skipping those nobody earned, capped at {@link MAX_AWARDS}. */
export function computeAwards(stats: readonly SnailStats[]): Award[] {
  const out: Award[] = [];
  for (const rule of RULES) {
    let winner: SnailStats | null = null;
    for (const s of stats) {
      if (rule.score(s) > 0 && (!winner || rule.score(s) > rule.score(winner))) winner = s;
    }
    if (!winner) continue;
    out.push({
      id: rule.id,
      title: rule.title,
      blurb: rule.blurb,
      snailId: winner.snailId,
      name: winner.name,
      teamId: winner.teamId,
      value: rule.value(winner),
    });
    if (out.length === MAX_AWARDS) break;
  }
  return out;
}
