/** Small music-theory helpers: note names, chords, scales and a compact melody notation. */

const LETTERS: Readonly<Record<string, number>> = {
  c: 0,
  d: 2,
  e: 4,
  f: 5,
  g: 7,
  a: 9,
  b: 11,
};

/** Semitones of the major scale. */
export const MAJOR = [0, 2, 4, 5, 7, 9, 11];
/** Semitones of the natural minor scale. */
export const MINOR = [0, 2, 3, 5, 7, 8, 10];

/** Pitch class 0..11 of a root name such as `c`, `bb` or `f#`. */
export function pitchClass(name: string): number {
  const base = LETTERS[name[0]!.toLowerCase()];
  if (base === undefined) throw new Error(`bad note ${name}`);
  const acc = name[1] === '#' ? 1 : name[1] === 'b' ? -1 : 0;
  return (base + acc + 12) % 12;
}

/** MIDI number of a note such as `c5` or `bb4` (c4 = 60). */
export function midiOf(note: string): number {
  const octave = Number(note[note.length - 1]);
  return (octave + 1) * 12 + pitchClass(note.slice(0, -1));
}

/** Frequency in Hz of a MIDI note. */
export function midiHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/** A triad (or seventh) as root pitch class and intervals. */
export interface Chord {
  root: number;
  tones: number[];
}

/** Parses `C`, `Am`, `Bb`, `E7`. */
export function chord(name: string): Chord {
  const m = /^([A-G][b#]?)(m?)(7?)$/.exec(name);
  if (!m) throw new Error(`bad chord ${name}`);
  const tones = [0, m[2] ? 3 : 4, 7];
  if (m[3]) tones.push(10);
  return { root: pitchClass(m[1]!), tones };
}

/** Chord notes as MIDI numbers, voiced upwards from at or above `floor`. */
export function voicing(c: Chord, floor: number): number[] {
  return c.tones
    .map((t) => {
      const pc = (c.root + t) % 12;
      return floor + ((pc - (floor % 12) + 12) % 12);
    })
    .sort((a, b) => a - b);
}

/** A melody note; beats from the bar start. `midi` is null for rests. */
export interface MelodyNote {
  beat: number;
  len: number;
  midi: number | null;
}

/** Parses a bar written as `e5:.5 g5:.5 -:1 c5:2` (note:beats). */
export function parseBar(text: string): MelodyNote[] {
  let beat = 0;
  return text.split(/\s+/).map((tok) => {
    const [name, len] = tok.split(':') as [string, string];
    const note = { beat, len: Number(len), midi: name === '-' ? null : midiOf(name) };
    beat += note.len;
    return note;
  });
}
