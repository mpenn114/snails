/** Cute synthesised snail gibberish: a buzzy source through two moving formant filters. */
import { between, hiss, tone, vary, type Kit } from './kit.js';

/** What a snail is expressing. */
export type VoiceMood = 'select' | 'ouch' | 'scared' | 'cheer' | 'taunt' | 'die' | 'effort';

/** Vowel formants in Hz (scaled up: these are tiny creatures). */
const VOWELS = {
  a: [1000, 1650],
  e: [620, 2500],
  i: [400, 3000],
  o: [620, 1150],
  u: [450, 950],
} as const;
type Vowel = keyof typeof VOWELS;

interface Syllable {
  /** Vowel glide from and to. */
  v: [Vowel, Vowel];
  /** Pitch multipliers at start and end. */
  p: [number, number];
  /** Length in seconds. */
  len: number;
  /** Gap before this syllable. */
  gap?: number;
}

/** Phrase shapes per mood; one variant is picked at random. */
export const PHRASES: Readonly<Record<VoiceMood, readonly (readonly Syllable[])[]>> = {
  select: [
    [
      { v: ['o', 'i'], p: [1, 1.2], len: 0.1 },
      { v: ['a', 'e'], p: [1.3, 1.5], len: 0.14, gap: 0.03 },
    ],
    [
      { v: ['i', 'a'], p: [1.2, 1], len: 0.09 },
      { v: ['u', 'u'], p: [1, 0.95], len: 0.07, gap: 0.02 },
      { v: ['e', 'i'], p: [1.1, 1.45], len: 0.13, gap: 0.02 },
    ],
  ],
  ouch: [
    [{ v: ['a', 'u'], p: [1.7, 0.9], len: 0.22 }],
    [
      { v: ['o', 'a'], p: [1.5, 1.6], len: 0.07 },
      { v: ['u', 'u'], p: [1.2, 0.85], len: 0.18, gap: 0.02 },
    ],
  ],
  scared: [
    [
      { v: ['i', 'i'], p: [1.5, 1.7], len: 0.06 },
      { v: ['i', 'i'], p: [1.6, 1.8], len: 0.06, gap: 0.04 },
      { v: ['i', 'e'], p: [1.7, 2.1], len: 0.2, gap: 0.04 },
    ],
  ],
  cheer: [
    [
      { v: ['u', 'i'], p: [1, 1.7], len: 0.16 },
      { v: ['e', 'i'], p: [1.6, 2], len: 0.28, gap: 0.05 },
    ],
  ],
  taunt: [
    [
      { v: ['e', 'e'], p: [1.3, 1.25], len: 0.09 },
      { v: ['a', 'e'], p: [1.05, 1], len: 0.09, gap: 0.05 },
      { v: ['e', 'e'], p: [1.35, 1.3], len: 0.09, gap: 0.05 },
      { v: ['a', 'o'], p: [1.05, 0.9], len: 0.18, gap: 0.05 },
    ],
  ],
  die: [
    [
      { v: ['a', 'o'], p: [1.8, 1.5], len: 0.35 },
      { v: ['o', 'u'], p: [1.55, 0.6], len: 0.9, gap: 0.02 },
    ],
  ],
  effort: [[{ v: ['u', 'o'], p: [0.95, 1.3], len: 0.1 }]],
};

/**
 * Speaking pitch of a snail, stable per id (220..440 Hz).
 * @param snailId snail id (missing ids share one pitch)
 */
export function voicePitch(snailId: string | undefined): number {
  let h = 2166136261;
  for (const c of snailId ?? 'snail') h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return 220 * Math.pow(2, ((h >>> 0) % 1000) / 1000);
}

/** One syllable: sawtooth plus soft sine, each formant a swept band-pass. */
function syllable(k: Kit, s: Syllable, at: number, base: number, mood: VoiceMood): void {
  const f = base * s.p[0];
  const to = base * s.p[1];
  const vib = { rate: mood === 'die' ? 7 : 11, depth: mood === 'die' ? 0.07 : 0.025 };
  const common = { at, f, to, dur: s.len + 0.03, attack: 0.018, hold: s.len * 0.6, vib };
  for (const n of [0, 1] as const) {
    tone(k, {
      ...common,
      wave: 'sawtooth',
      g: n === 0 ? 0.55 : 0.32,
      filter: { type: 'bandpass', f: VOWELS[s.v[0]][n], to: VOWELS[s.v[1]][n], q: n === 0 ? 4 : 7 },
    });
  }
  tone(k, { ...common, g: 0.12 });
  hiss(k, { at, g: 0.05, dur: 0.025, filter: { type: 'bandpass', f: VOWELS[s.v[0]][1], q: 2 } });
}

/** Schedules a short phrase for a snail. */
export function speak(k: Kit, mood: VoiceMood, snailId: string | undefined): void {
  const set = PHRASES[mood];
  const phrase = set[Math.floor(k.rand() * set.length) % set.length]!;
  const base = vary(k, voicePitch(snailId), 0.04);
  const rate = between(k, 0.92, 1.08);
  let at = 0;
  for (const s of phrase) {
    at += (s.gap ?? 0) * rate;
    syllable(k, { ...s, len: s.len * rate }, at, base, mood);
    at += s.len * rate;
  }
}
