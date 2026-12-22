import { safeStorage } from '../hud/preferences';
import { loadProgress, type Store } from '../trials/progress';
import { HAT_RULES, hatOpen } from './hat-locks';
import { emptyProfile, type Profile } from './model';

const KEY = 'snails.profile.v1';

/** Reads the profile; anything unreadable counts as a new one. */
export function loadProfile(store: Store | undefined = safeStorage()): Profile {
  const base = emptyProfile();
  try {
    const raw = JSON.parse(store?.getItem(KEY) ?? 'null') as Partial<Profile> | null;
    return {
      stats: { ...base.stats, ...raw?.stats },
      unlocked: Array.isArray(raw?.unlocked) ? raw.unlocked : [],
    };
  } catch {
    return base;
  }
}

/** Saves the profile; storage failures are ignored (it is a convenience). */
export function saveProfile(profile: Profile, store: Store | undefined = safeStorage()): void {
  try {
    store?.setItem(KEY, JSON.stringify(profile));
  } catch {
    // Private mode or full storage.
  }
}

/** Trial stars earned in all, and trials cleared. */
export function trialTotals(store: Store | undefined = safeStorage()): {
  stars: number;
  cleared: number;
} {
  const all = Object.values(loadProgress(store));
  return {
    stars: all.reduce((n, b) => n + b.stars, 0),
    cleared: all.filter((b) => b.stars > 0).length,
  };
}

/** Whether this computer may dress its own players in a hat. */
export function hatAvailable(id: string): boolean {
  return hatOpen(id, loadProfile().unlocked, trialTotals().stars);
}

/** Hats that had to be earned and have been (shown in gold). */
export function hatEarned(id: string): boolean {
  return id in HAT_RULES && hatAvailable(id);
}
