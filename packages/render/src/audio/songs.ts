/** The score: original tunes for every mood, written as chords plus melody bars. */
import { MAJOR, MINOR, pitchClass } from './theory.js';

/** Musical situations. */
export type Mood = 'lobby' | 'match' | 'tense' | 'sudden' | 'victory';

/** A section of a song: one chord and one melody bar per bar. */
export interface Section {
  chords: string[];
  melody: string[];
  lead: 'whistle' | 'marimba' | 'glock' | 'none';
  /** Highest intensity layer this section uses (keeps intros and bridges airy). */
  cap?: number;
}

/** A looping song. */
export interface Song {
  bpm: number;
  /** Position of the off-beat eighth within the beat (0.5 straight, 0.66 triplet). */
  swing: number;
  /** Scale pitch classes; melody and chords stay inside (plus chord tones). */
  scale: number[];
  sections: Record<string, Section>;
  /** Play order; after the end it repeats from `loopFrom`. */
  form: string[];
  loopFrom: number;
  /** Rhythm feel. */
  drive: 'bounce' | 'drive' | 'march';
}

const scaleOf = (root: string, steps: number[]): number[] =>
  steps.map((s) => (s + pitchClass(root)) % 12);

const rest4 = ['-:4', '-:4', '-:4', '-:4'];

/** "Lettuce Stroll": the match theme. */
const MATCH: Song = {
  bpm: 108,
  swing: 0.62,
  scale: scaleOf('c', MAJOR),
  drive: 'bounce',
  form: ['intro', 'a', 'b', 'a2', 'bridge'],
  loopFrom: 1,
  sections: {
    intro: { chords: ['C', 'Am', 'F', 'G'], melody: rest4, lead: 'none', cap: 1 },
    a: {
      chords: ['C', 'Am', 'F', 'G', 'C', 'Am', 'Dm', 'G'],
      lead: 'whistle',
      melody: [
        'e5:.5 g5:.5 -:.5 a5:.5 g5:1 e5:1',
        'c5:.5 e5:.5 -:.5 g5:.5 e5:1 a4:1',
        'a4:.5 c5:.5 f5:1 e5:.5 d5:.5 c5:1',
        'd5:1.5 b4:.5 g4:1 -:1',
        'e5:.5 g5:.5 -:.5 a5:.5 g5:1 e5:1',
        'c5:.5 e5:.5 -:.5 a5:.5 g5:1 e5:1',
        'f5:.5 e5:.5 d5:.5 f5:.5 a5:1 f5:1',
        'd5:.5 e5:.5 d5:.5 b4:.5 g4:2',
      ],
    },
    b: {
      chords: ['F', 'G', 'Em', 'Am', 'F', 'G', 'C', 'G'],
      lead: 'marimba',
      melody: [
        'a5:1 g5:.5 f5:.5 a5:2',
        'b5:1 a5:.5 g5:.5 d5:2',
        'g5:.5 g5:.5 e5:.5 g5:.5 b5:1 g5:1',
        'a5:1.5 g5:.5 e5:2',
        'f5:.5 g5:.5 a5:.5 c6:.5 a5:1 f5:1',
        'g5:.5 a5:.5 b5:.5 d6:.5 b5:1 g5:1',
        'c6:1 g5:.5 e5:.5 c5:1 e5:1',
        'g5:.5 -:.5 g5:.5 -:.5 d5:1 b4:1',
      ],
    },
    // The hook again, developed: it climbs higher and fills its own gaps.
    a2: {
      chords: ['C', 'Am', 'F', 'G', 'C', 'Am', 'Dm', 'G'],
      lead: 'whistle',
      melody: [
        'e5:.5 g5:.5 c6:.5 a5:.5 g5:.5 a5:.5 e5:1',
        'c5:.5 e5:.5 -:.5 g5:.5 e5:.5 d5:.5 a4:1',
        'a4:.5 c5:.5 f5:.5 a5:.5 g5:.5 f5:.5 e5:.5 c5:.5',
        'd5:.5 g5:.5 b5:1 a5:.5 g5:.5 -:1',
        'e5:.5 g5:.5 -:.5 a5:.5 g5:1 c6:1',
        'a5:.5 e5:.5 -:.5 c6:.5 a5:1 g5:1',
        'f5:.5 e5:.5 d5:.5 f5:.5 a5:.5 c6:.5 a5:1',
        'b5:.5 a5:.5 g5:.5 f5:.5 d5:2',
      ],
    },
    bridge: {
      chords: ['Am', 'Em', 'F', 'C', 'Dm', 'Am', 'Dm', 'G'],
      lead: 'glock',
      cap: 2,
      melody: [
        'c5:2 e5:2',
        'b4:2 e5:2',
        'a4:1 c5:1 f5:2',
        'e5:3 -:1',
        'd5:1 f5:1 a5:2',
        'c6:1 b5:.5 a5:.5 e5:2',
        'f5:1 e5:1 d5:1 f5:1',
        'g5:.5 a5:.5 b5:.5 c6:.5 d6:2',
      ],
    },
  },
};

/** "Under the Flowerpot": relaxed lobby music. */
const LOBBY: Song = {
  bpm: 92,
  swing: 0.64,
  scale: scaleOf('f', MAJOR),
  drive: 'bounce',
  form: ['intro', 'a', 'b'],
  loopFrom: 1,
  sections: {
    intro: { chords: ['F', 'Dm', 'Bb', 'C'], melody: rest4, lead: 'none', cap: 1 },
    a: {
      chords: ['F', 'Dm', 'Bb', 'C', 'F', 'Dm', 'Gm', 'C'],
      lead: 'marimba',
      melody: [
        'a4:1 c5:.5 f5:1.5 -:1',
        'f5:.5 e5:.5 d5:1 a4:2',
        'bb4:1 d5:.5 f5:1.5 -:1',
        'e5:.5 d5:.5 c5:1 g4:2',
        'a4:1 c5:.5 f5:1.5 a5:1',
        'a5:.5 g5:.5 f5:1 d5:2',
        'g5:.5 f5:.5 d5:.5 bb4:.5 d5:2',
        'e5:1 g5:1 c5:2',
      ],
    },
    b: {
      chords: ['Bb', 'C', 'Am', 'Dm', 'Bb', 'C', 'F', 'C'],
      lead: 'whistle',
      melody: [
        'd5:1.5 f5:.5 bb5:2',
        'c5:1.5 e5:.5 g5:2',
        'c5:1 e5:1 a5:1 e5:1',
        'f5:3 -:1',
        'd5:.5 f5:.5 bb5:1 a5:1 f5:1',
        'e5:.5 g5:.5 c6:1 bb5:1 g5:1',
        'a5:1 f5:1 c5:2',
        'e5:1 -:1 c5:.5 e5:.5 g5:1',
      ],
    },
  },
};

/** "Ticking Trowel": low time. */
const TENSE: Song = {
  bpm: 126,
  swing: 0.54,
  scale: scaleOf('a', MINOR),
  drive: 'drive',
  form: ['a', 'b'],
  loopFrom: 0,
  sections: {
    a: {
      chords: ['Am', 'Am', 'F', 'E'],
      lead: 'marimba',
      melody: [
        'a5:.5 -:.5 e5:.5 -:.5 a5:.5 c6:.5 b5:1',
        'a5:.5 -:.5 e5:.5 -:.5 c5:.5 e5:.5 a5:1',
        'a5:.5 -:.5 f5:.5 -:.5 a5:.5 c6:.5 a5:1',
        'g#5:.5 -:.5 e5:.5 -:.5 g#5:.5 b5:.5 e5:1',
      ],
    },
    b: {
      chords: ['Dm', 'Am', 'F', 'E'],
      lead: 'glock',
      melody: ['d5:1 f5:1 a5:1 d6:1', 'c6:1 a5:1 e5:2', 'f5:1 a5:1 c6:2', 'b5:1 g#5:1 e5:2'],
    },
  },
};

/** "Rising Tide": sudden death. */
const SUDDEN: Song = {
  bpm: 144,
  swing: 0.5,
  scale: scaleOf('d', MINOR),
  drive: 'march',
  form: ['a', 'b'],
  loopFrom: 0,
  sections: {
    a: {
      chords: ['Dm', 'Bb', 'Gm', 'A'],
      lead: 'whistle',
      melody: ['d5:1.5 a5:.5 a5:2', 'bb5:1.5 a5:.5 f5:2', 'g5:1 bb5:1 d6:2', 'c#6:1.5 a5:.5 e5:2'],
    },
    b: {
      chords: ['Dm', 'C', 'Bb', 'A'],
      lead: 'marimba',
      melody: [
        'd6:.5 a5:.5 f5:.5 a5:.5 d6:1 -:1',
        'c6:.5 g5:.5 e5:.5 g5:.5 c6:1 -:1',
        'bb5:.5 f5:.5 d5:.5 f5:.5 bb5:1 -:1',
        'a5:.5 c#6:.5 e6:.5 c#6:.5 a5:2',
      ],
    },
  },
};

/** "Champion Gastropod": victory, then a relaxed reprise. */
const VICTORY: Song = {
  bpm: 120,
  swing: 0.6,
  scale: scaleOf('c', MAJOR),
  drive: 'march',
  form: ['a', 'b'],
  loopFrom: 1,
  sections: {
    a: {
      chords: ['C', 'F', 'G', 'C'],
      lead: 'whistle',
      melody: [
        'g5:.5 g5:.5 g5:.5 e5:.5 c6:2',
        'a5:.5 a5:.5 a5:.5 f5:.5 c6:2',
        'b5:.5 c6:.5 d6:1 g5:1 b5:1',
        'c6:3 -:1',
      ],
    },
    b: {
      chords: ['F', 'C', 'G', 'C'],
      lead: 'marimba',
      melody: ['a5:1 f5:1 c5:2', 'g5:1 e5:1 c5:2', 'd5:.5 g5:.5 b5:1 d6:2', 'c6:2 -:2'],
    },
  },
};

/** Every song by mood. */
export const SONGS: Readonly<Record<Mood, Song>> = {
  lobby: LOBBY,
  match: MATCH,
  tense: TENSE,
  sudden: SUDDEN,
  victory: VICTORY,
};

/**
 * The section and bar-in-section playing at a running bar count.
 * @param song the song
 * @param bar bars since the song started
 */
export function locate(song: Song, bar: number): { name: string; section: Section; index: number } {
  const bars = (names: string[]): number =>
    names.reduce((n, s) => n + song.sections[s]!.chords.length, 0);
  const total = bars(song.form);
  const head = bars(song.form.slice(0, song.loopFrom));
  let left = bar < total ? bar : head + ((bar - total) % (total - head));
  for (const name of song.form) {
    const section = song.sections[name]!;
    if (left < section.chords.length) return { name, section, index: left };
    left -= section.chords.length;
  }
  throw new Error('empty song');
}
