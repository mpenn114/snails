import type { WeaponLike } from './weapon-list';

/** Headline numbers of a weapon, for the arsenal cards. */
export interface WeaponStats {
  /** Highest damage of one hit (0 when the weapon hurts nobody directly). */
  damage: number;
  /** Hits per use (pattern, or one). */
  hits: number;
  /** Largest blast radius in metres. */
  radius: number;
  /** How strongly wind pushes it (0 to 1). */
  wind: number;
}

/** Picker tabs. */
export const WEAPON_TABS = [
  { id: 'all', label: 'All' },
  { id: 'blast', label: 'Blasts' },
  { id: 'close', label: 'Close' },
  { id: 'special', label: 'Special' },
] as const;

/** Id of a picker tab. */
export type WeaponTab = (typeof WEAPON_TABS)[number]['id'];

/** Which tab (besides "All") lists a weapon of this category. */
export function weaponTab(category: string | undefined): Exclude<WeaponTab, 'all'> {
  if (category === 'melee' || category === 'digger') return 'close';
  if (category === 'special' || category === 'utility') return 'special';
  return 'blast';
}

const num = (v: unknown): number => (typeof v === 'number' ? v : 0);

function scan(effects: readonly unknown[] | undefined, out: WeaponStats): void {
  for (const raw of effects ?? []) {
    if (typeof raw !== 'object' || raw === null) continue;
    const e = raw as Record<string, unknown>;
    if (e.type === 'damage') out.damage = Math.max(out.damage, num(e.maxDamage));
    if (e.type === 'damage' || e.type === 'carve') out.radius = Math.max(out.radius, num(e.radius));
    if (Array.isArray(e.effects)) scan(e.effects, out);
  }
}

/** Damage, hit count, blast radius and wind sensitivity read from the weapon definition. */
export function weaponStats(w: WeaponLike): WeaponStats {
  const out: WeaponStats = {
    damage: 0,
    hits: w.pattern?.count ?? 1,
    radius: w.melee?.reach ?? 0,
    wind: num(w.launch?.windScale),
  };
  scan(w.effects, out);
  for (const raw of w.effects ?? []) {
    const line = (raw as { line?: { count?: unknown } } | null)?.line;
    if (line) out.hits = Math.max(out.hits, num(line.count));
  }
  return out;
}

const BLURBS: Readonly<Record<string, string>> = {
  'pebble-toss': 'Trusty lobbed pebble. Never runs out.',
  'salt-shaker': 'A cloud of salt. Snails hate salt.',
  'slime-grenade': 'Bouncing goo that blows after a fuse.',
  'pebble-roller': 'A boulder that rolls along the ground.',
  'radula-missile': 'Steer it with the stick while it flies.',
  'dew-bomb': 'Water balloon that leaves a drowning puddle.',
  'shell-drill': 'Bores a tunnel through the terrain.',
  'shell-bash': 'Headbutt whoever is right in front of you.',
  'slime-rope': 'Swing up to high ledges. Not an attack.',
  'spore-cloud': 'A lingering cloud that drifts and stings.',
  'beetle-barrage': 'Mark a line; beetles strike two turns later.',
  'snail-mail': 'Post yourself somewhere else.',
  'lettuce-wall': 'Plant a crunchy wall to hide behind.',
  'dew-whirl': 'A whirlpool that drags snails together.',
  'pepper-sneeze': 'Ah-choo! Blows neighbours flying.',
  'seed-pod-mine': 'Lies in wait and pops when a snail creeps close.',
  'conker-splitter': 'Bounces, then bursts into six conkers.',
  'acid-rain': 'Calls down a stinging green cloud.',
  'egg-timer': 'Sticks where it lands and blows two turns later.',
  'frost-lettuce': 'A chilly blast that slows snails down.',
  'salt-lamp': 'Scatters salt patches along a line next turn.',
  'swap-slug': 'Trade places with another snail.',
};

/** One friendly sentence about a weapon (empty when unknown). */
export function weaponBlurb(id: string): string {
  return BLURBS[id.slice(id.indexOf(':') + 1)] ?? '';
}
