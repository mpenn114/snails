import { ACHIEVEMENTS } from './achievements';

/** What opens a hat on the host computer: an achievement, or a number of trial stars. */
export type HatRule = { achievement: string } | { stars: number };

/** Hats not listed here are free from the start. */
export const HAT_RULES: Readonly<Record<string, HatRule>> = {
  crown: { achievement: 'five-wins' },
  viking: { achievement: 'dunk' },
  pirate: { achievement: 'long' },
  chef: { achievement: 'crates' },
  wizard: { achievement: 'arsenal' },
  cowboy: { achievement: 'triple' },
  headphones: { stars: 12 },
  cone: { achievement: 'glug' },
  graduation: { stars: 24 },
  halo: { achievement: 'clean' },
};

/** Whether the host has earned a hat (free hats count as earned). */
export function hatOpen(id: string, unlocked: readonly string[], stars: number): boolean {
  const rule = HAT_RULES[id];
  if (!rule) return true;
  return 'stars' in rule ? stars >= rule.stars : unlocked.includes(rule.achievement);
}

/** How to earn a hat, in words. */
export function hatHint(id: string): string {
  const rule = HAT_RULES[id];
  if (!rule) return 'Yours from the start';
  if ('stars' in rule) return `Earn ${rule.stars} trial stars`;
  return ACHIEVEMENTS.find((x) => x.id === rule.achievement)?.blurb ?? '';
}
