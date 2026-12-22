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

function bassLine(song: Song, c: Chord, next: Chord): BarNote[] {
  const root = voicing({ root: c.root, tones: [0] }, 40)[0]!;
  const fifth = root + 7;
  if (song.drive === 'drive') {
    return [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5].map((b, i) =>
      note('bass', b, 0.4, i === 3 || i === 7 ? root + 12 : root, i % 2 ? 0.6 : 0.85),
    );
  }
  const lead = voicing({ root: next.root, tones: [0] }, 40)[0]!;
  // Walk up or down to the next chord on the last off-beat.
  const walk = lead === root ? fifth : lead + (lead > root ? -5 : 7);
  const inScale = song.scale.includes(walk % 12) ? walk : fifth;
  return [
    note('bass', 0, 0.9, root, 1),
    note('bass', 1.5, 0.4, root, 0.55),
    note('bass', 2, 0.9, fifth, 0.85),
    note('bass', 3.5, 0.4, inScale, 0.6),
  ];
}

function strums(c: Chord, drive: Song['drive']): BarNote[] {
  const notes = voicing(c, 60);
  const beats = drive === 'march' ? [0, 1, 2, 3] : [1, 2.5, 3];
  return beats.flatMap((b) =>
    notes.map((m, i) => note('uke', b + i * 0.03, 0.5, m, b === 2.5 ? 0.6 : 0.8)),
  );
}

function arpeggio(c: Chord): BarNote[] {
  const v = voicing(c, 60);
  return [v[0]!, v[1]!, v[2]!, v[1]!].map((m, i) => note('marimba', i, 0.8, m, 0.35));
}

function percussion(song: Song, intensity: number): BarNote[] {
  const out: BarNote[] = [];
  if (intensity >= 1) {
    for (let i = 0; i < 8; i++) out.push(note('shaker', i / 2, 0.2, 0, i % 2 ? 0.9 : 0.5));
  }
  if (intensity >= 2) out.push(note('wood', 1, 0.2, 0, 0.8), note('wood', 3, 0.2, 0, 1));
  if (intensity >= 3 || song.drive !== 'bounce') {
    out.push(note('kick', 0, 0.4, 0, 1), note('kick', 2, 0.4, 0, 0.85));
    out.push(note('brush', 1, 0.3, 0, 0.7), note('brush', 3, 0.3, 0, 0.8));
  }
  if (song.drive === 'march') {
    out.push(note('timp', 0, 1, 0, 0.8), note('timp', 3.5, 0.4, 0, 0.5));
  }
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
  const comp = level >= 1 ? strums(c, song.drive) : arpeggio(c);
  return [
    ...pad,
    ...bassLine(song, c, next),
    ...comp,
    ...percussion(song, level),
    ...melody(section, index, level),
  ].map((n) => ({ ...n, beat: swung(n.beat, song.swing) }));
}
