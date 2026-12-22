/** Quality tiers offered in the menu. */
export const MENU_TIERS = ['low', 'medium', 'high'] as const;
/** A menu quality tier. */
export type MenuTier = (typeof MENU_TIERS)[number];

/** Display-side options that are not audio. */
export interface DisplayPrefs {
  tier: MenuTier | null;
  reducedMotion: boolean | null;
}

/** localStorage key. */
export const PREFS_KEY = 'snails.display';

/** Parses stored preferences; anything invalid means "no preference". */
export function parsePrefs(raw: string | null | undefined): DisplayPrefs {
  const out: DisplayPrefs = { tier: null, reducedMotion: null };
  try {
    const o = JSON.parse(raw ?? 'null') as Record<string, unknown> | null;
    out.tier = MENU_TIERS.find((t) => t === o?.tier) ?? null;
    if (typeof o?.reducedMotion === 'boolean') out.reducedMotion = o.reducedMotion;
  } catch {
    // Corrupt storage is the same as none.
  }
  return out;
}

/** The browser's storage, or undefined when it is blocked. */
export function safeStorage(): Storage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

/** Loads preferences, never throwing. */
export function loadPrefs(): DisplayPrefs {
  try {
    return parsePrefs(safeStorage()?.getItem(PREFS_KEY));
  } catch {
    return parsePrefs(null);
  }
}

/** Saves preferences, ignoring failures. */
export function savePrefs(p: DisplayPrefs): void {
  try {
    safeStorage()?.setItem(PREFS_KEY, JSON.stringify(p));
  } catch {
    // Storage is a convenience only.
  }
}
