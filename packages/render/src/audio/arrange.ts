/** Turns a bar of the score into timed instrument notes, layered by intensity. Pure. */
import { locate, type Section, type Song } from './songs.js';
import { chord, parseBar, voicing, type Chord } from './theory.js';

/** Instrument names. */
export type Instrument =
  | 'bass'
  | 'uke'
  | 'pad'
  | 'whistle'
  | 'marimba'
  | 'glock'
  | 'shaker'
  | 'wood'
  | 'kick'
  | 'brush'
  | 'timp';

/** A note of one bar; `beat` and `len` are in beats, `midi` is 0 for unpitched drums. */
export interface BarNote {
  inst: Instrument;
  beat: number;
  len: number;
  midi: number;
  vel: number;
}

const note = (inst: Instrument, beat: number, len: number, midi: number, vel: number): BarNote => ({
  inst,
  beat,
  len,
  midi,
  vel,
});

/** Applies swing: off-beat eighths move later. */
export function swung(beat: number, swing: number): number {
  const whole = Math.floor(beat);
  return Math.abs(beat - whole - 0.5) < 1e-6 ? whole + swing : beat;
}

/** The `steps`-th scale note above (or below) a MIDI note. */
function scaleStep(scale: readonly number[], from: number, steps: number): number {
  let midi = from;
  for (let left = Math.abs(steps); left > 0;) {
    midi += Math.sign(steps);
    if (scale.includes(midi % 12)) left--;
  }
  return midi;
}

const rootOf = (c: Chord): number => voicing({ root: c.root, tones: [0] }, 40)[0]!;

/** Walks by step into the next chord's root, for the bar before a new phrase. */
function walkingBass(song: Song, c: Chord, next: Chord): BarNote[] {
  const root = rootOf(c);
  const target = rootOf(next);
  const dir = target >= root ? -1 : 1;
  return [
    note('bass', 0, 0.9, root, 1),
    note('bass', 1, 0.9, root + 7, 0.75),
    note('bass', 2, 0.9, scaleStep(song.scale, target, dir * 2), 0.8),
    note('bass', 3, 0.9, scaleStep(song.scale, target, dir), 0.9),
  ];
}

function bassLine(song: Song, c: Chord, next: Chord, bar: number, fill: boolean): BarNote[] {
  const root = rootOf(c);
  const [, third, fifth] = voicing(c, root);
  if (song.drive === 'drive') {
    const up = bar % 2 ? [3, 7] : [3, 6];
    return [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5].map((b, i) =>
      note(
        'bass',
        b,
        0.4,
        up.includes(i) ? root + 12 : i === 5 ? root + 7 : root,
        i % 2 ? 0.55 : 0.9,
      ),
    );
  }
  if (fill) return walkingBass(song, c, next);
  const shapes: BarNote[][] = [
    [
      note('bass', 0, 0.9, root, 1),
      note('bass', 1.5, 0.4, root, 0.55),
      note('bass', 2, 0.9, root + 7, 0.85),
      note('bass', 3.5, 0.4, root + 12, 0.5),
    ],
    [
      note('bass', 0, 0.9, root, 1),
      note('bass', 1, 0.9, third!, 0.7),
      note('bass', 2, 1.4, fifth!, 0.85),
      note('bass', 3.5, 0.4, third!, 0.55),
    ],
    [
      note('bass', 0, 1.4, root, 1),
      note('bass', 2, 0.4, root + 12, 0.7),
      note('bass', 2.5, 0.9, root + 7, 0.75),
    ],
  ];
  return shapes[bar % shapes.length]!;
}

/** Ukulele rhythm alternates over two bars so it breathes. */
function strums(c: Chord, drive: Song['drive'], bar: number): BarNote[] {
  const notes = voicing(c, 60);
  const beats = drive === 'march' ? [0, 1, 2, 3] : bar % 2 ? [1, 1.5, 2.5, 3.5] : [1, 2.5, 3];
  return beats.flatMap((b) =>
    notes.map((m, i) => note('uke', b + i * 0.03, 0.5, m, b % 1 ? 0.55 : 0.8)),
  );
}

/** A marimba reply that answers the tune when it pauses at the end of a two-bar call. */
function answer(section: Section, index: number, c: Chord): BarNote[] {
  if (section.lead === 'none' || section.lead === 'marimba' || index % 2 === 0) return [];
  const last = parseBar(section.melody[index]!).at(-1)!;
  if (last.midi !== null && last.len < 2) return [];
  const [a, b, d] = voicing(c, 60);
  return [a!, b!, d!].map((m, i) => note('marimba', 2.5 + i * 0.5, 0.4, m, 0.55 + i * 0.1));
}

function arpeggio(c: Chord): BarNote[] {
  const v = voicing(c, 60);
  return [v[0]!, v[1]!, v[2]!, v[1]!].map((m, i) => note('marimba', i, 0.8, m, 0.35));
}

/** A drum pickup into the next phrase. */
const FILL: readonly BarNote[] = [
  note('brush', 2.5, 0.2, 0, 0.6),
  note('wood', 3, 0.2, 0, 0.8),
  note('brush', 3.25, 0.2, 0, 0.5),
  note('wood', 3.5, 0.2, 0, 0.9),
  note('brush', 3.75, 0.2, 0, 0.8),
  note('kick', 3.5, 0.3, 0, 0.8),
];

function shakers(bar: number): BarNote[] {
  const accents = [0.55, 0.85, 0.4, 0.95, 0.6, 0.8, 0.45, 1];
  const out = accents.map((v, i) => note('shaker', i / 2, 0.2, 0, v));
  // Every other bar a quick double at the end.
  if (bar % 2) out.push(note('shaker', 3.75, 0.1, 0, 0.5));
  return out;
}

function percussion(song: Song, intensity: number, bar: number, fill: boolean): BarNote[] {
  const out: BarNote[] = [];
  if (intensity >= 1) out.push(...shakers(bar));
  if (intensity >= 2) out.push(note('wood', 1, 0.2, 0, 0.8), note('wood', 3, 0.2, 0, 1));
  if (intensity >= 3 || song.drive !== 'bounce') {
    out.push(note('kick', 0, 0.4, 0, 1), note('kick', 2, 0.4, 0, 0.85));
    if (bar % 2) out.push(note('kick', 2.5, 0.3, 0, 0.55));
    out.push(note('brush', 1, 0.3, 0, 0.7), note('brush', 3, 0.3, 0, 0.8));
  }
  if (song.drive === 'march') {
    out.push(note('timp', 0, 1, 0, 0.8), note('timp', 3.5, 0.4, 0, 0.5));
  }
  if (fill && intensity >= 1) out.push(...FILL);
  return out;
}

function melody(section: Section, index: number, intensity: number): BarNote[] {
  if (section.lead === 'none' || intensity < 2) return [];
  const lead = section.lead;
  return parseBar(section.melody[index]!).flatMap((n) => {
    if (n.midi === null) return [];
    const main = note(lead, n.beat, n.len, n.midi, n.beat % 1 === 0 ? 0.95 : 0.75);
    // A glockenspiel doubles the tune an octave up on the fullest layer.
    return intensity >= 3 && lead !== 'glock'
      ? [main, note('glock', n.beat, n.len, n.midi + 12, 0.3)]
      : [main];
  });
}

/**
 * The notes of one bar.
 * @param song the song
 * @param bar running bar count
 * @param intensity 0 (bed) .. 3 (everything)
 */
export function arrangeBar(song: Song, bar: number, intensity: number): BarNote[] {
  const { section, index } = locate(song, bar);
  const level = Math.min(intensity, section.cap ?? 3);
  const c = chord(section.chords[index]!);
  const next = chord(locate(song, bar + 1).section.chords[locate(song, bar + 1).index]!);
  const pad = voicing(c, 55).map((m) => note('pad', 0, 4, m, 0.6));
  const comp = level >= 1 ? strums(c, song.drive, bar) : arpeggio(c);
  // The last bar of each four-bar phrase leads into the next.
  const fill = index % 4 === 3;
  return [
    ...pad,
    ...bassLine(song, c, next, bar, fill),
    ...comp,
    ...percussion(song, level, bar, fill),
    ...melody(section, index, level),
    ...(level >= 2 ? answer(section, index, c) : []),
  ].map((n) => ({ ...n, beat: swung(n.beat, song.swing) }));
}
