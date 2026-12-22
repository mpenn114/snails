/** Persisted audio preferences. */
import { BUS_NAMES, type BusLevels } from './mixer.js';

/** Persisted audio preferences. */
export interface AudioSettings {
  muted: boolean;
  /** Master volume 0..1. */
  volume: number;
  /** Per-bus volumes; absent buses use the defaults. */
  levels?: Partial<BusLevels>;
}

/** Defaults when nothing valid is stored. */
export const DEFAULT_AUDIO: AudioSettings = { muted: false, volume: 0.8 };

/** localStorage key. */
export const AUDIO_KEY = 'snails.audio';

const clamp = (v: number): number => Math.min(1, Math.max(0, v));

function parseLevels(raw: unknown): Partial<BusLevels> | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined;
  const out: Partial<BusLevels> = {};
  for (const name of BUS_NAMES) {
    const v = (raw as Record<string, unknown>)[name];
    if (typeof v === 'number' && Number.isFinite(v)) out[name] = clamp(v);
  }
  return Object.keys(out).length ? out : undefined;
}

/**
 * Parses stored audio settings JSON; invalid fields fall back to defaults.
 * @param raw stored string or null
 */
export function parseAudioSettings(raw: string | null | undefined): AudioSettings {
  if (!raw) return { ...DEFAULT_AUDIO };
  try {
    const o: unknown = JSON.parse(raw);
    if (typeof o !== 'object' || o === null) return { ...DEFAULT_AUDIO };
    const r = o as Record<string, unknown>;
    const v = typeof r.volume === 'number' && Number.isFinite(r.volume) ? r.volume : undefined;
    const levels = parseLevels(r.levels);
    return {
      muted: r.muted === true,
      volume: v === undefined ? DEFAULT_AUDIO.volume : clamp(v),
      ...(levels ? { levels } : {}),
    };
  } catch {
    return { ...DEFAULT_AUDIO };
  }
}

/**
 * Loads settings; storage failures yield defaults.
 * @param storage a Storage or undefined
 */
export function loadAudioSettings(storage: Pick<Storage, 'getItem'> | undefined): AudioSettings {
  try {
    return parseAudioSettings(storage?.getItem(AUDIO_KEY));
  } catch {
    return { ...DEFAULT_AUDIO };
  }
}

/**
 * Persists settings; failures are ignored. Stored bus volumes are kept when `s` has none.
 * @param storage a Storage or undefined
 * @param s settings
 */
export function saveAudioSettings(
  storage: (Pick<Storage, 'setItem'> & Partial<Pick<Storage, 'getItem'>>) | undefined,
  s: AudioSettings,
): void {
  try {
    const old = storage?.getItem
      ? parseAudioSettings(storage.getItem(AUDIO_KEY)).levels
      : undefined;
    const levels = s.levels ?? old;
    storage?.setItem(AUDIO_KEY, JSON.stringify(levels ? { ...s, levels } : s));
  } catch {
    // Storage is a convenience only.
  }
}

/**
 * Whether a URL query asks for silence (`?mute=1` or `?mute=true`).
 * @param search `location.search`
 */
export function muteFromQuery(search: string): boolean {
  const v = new URLSearchParams(search).get('mute');
  return v === '1' || v === 'true';
}
