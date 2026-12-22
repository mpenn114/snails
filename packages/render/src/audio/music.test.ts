import { describe, expect, it } from 'vitest';
import { arrangeBar, swung } from './arrange.js';
import { locate, SONGS, type Mood } from './songs.js';
import { chord, midiOf, parseBar, voicing } from './theory.js';

const moods = Object.keys(SONGS) as Mood[];

describe('theory', () => {
  it('reads notes, chords and bars', () => {
    expect(midiOf('c4')).toBe(60);
    expect(midiOf('bb4')).toBe(70);
    expect(voicing(chord('Am'), 60).map((m) => m % 12)).toEqual([0, 4, 9]);
    expect(parseBar('c5:1 -:1 e5:2').map((n) => n.beat)).toEqual([0, 1, 2]);
  });
  it('swings only the off-beat eighths', () => {
    expect(swung(1.5, 0.62)).toBeCloseTo(1.62);
    expect(swung(2, 0.62)).toBe(2);
  });
});

describe.each(moods)('the %s song', (mood) => {
  const song = SONGS[mood];
  it('has four-beat bars, one per chord', () => {
    for (const [name, s] of Object.entries(song.sections)) {
      expect(s.melody, name).toHaveLength(s.chords.length);
      for (const bar of s.melody) {
        const notes = parseBar(bar);
        expect(
          notes.reduce((n, x) => n + x.len, 0),
          `${name}: ${bar}`,
        ).toBe(4);
      }
    }
    for (const name of song.form) expect(song.sections[name]).toBeDefined();
  });
  it('stays in its key or on the chord at every intensity', () => {
    for (let bar = 0; bar < 60; bar++) {
      const { section, index } = locate(song, bar);
      const c = chord(section.chords[index]!);
      const allowed = new Set([...song.scale, ...c.tones.map((t) => (c.root + t) % 12)]);
      for (let level = 0; level <= 3; level++) {
        for (const n of arrangeBar(song, bar, level)) {
          if (!n.midi) continue;
          expect(allowed.has(n.midi % 12), `${mood} bar ${bar} ${n.inst} ${n.midi}`).toBe(true);
          expect(n.beat).toBeGreaterThanOrEqual(0);
          expect(n.beat).toBeLessThan(4.2);
        }
      }
    }
  });
  it('lands most melody downbeats on chord tones', () => {
    let on = 0;
    let total = 0;
    for (const s of Object.values(song.sections)) {
      if (s.lead === 'none') continue;
      s.melody.forEach((bar, i) => {
        const c = chord(s.chords[i]!);
        const first = parseBar(bar)[0]!;
        if (first.midi === null) return;
        total++;
        if (c.tones.some((t) => (c.root + t) % 12 === first.midi! % 12)) on++;
      });
    }
    expect(on / total).toBeGreaterThan(0.7);
  });
});

describe('arrangement', () => {
  it('adds layers with intensity', () => {
    const size = (level: number): number => arrangeBar(SONGS.match, 6, level).length;
    expect(size(3)).toBeGreaterThan(size(2));
    expect(size(2)).toBeGreaterThan(size(1));
    expect(arrangeBar(SONGS.match, 6, 1).some((n) => n.inst === 'whistle')).toBe(false);
  });
  it('fills phrase ends, answers the tune and never repeats a bar twice running', () => {
    const part = (bar: number, inst: string): string =>
      JSON.stringify(arrangeBar(SONGS.match, bar, 3).filter((n) => n.inst === inst));
    const count = (bar: number): number =>
      arrangeBar(SONGS.match, bar, 3).filter((n) => n.inst === 'brush').length;
    expect(count(7)).toBeGreaterThan(count(6));
    // Bar 5 is the second bar of the tune, which ends on a held note.
    expect(arrangeBar(SONGS.match, 7, 2).some((n) => n.inst === 'marimba')).toBe(true);
    for (let bar = 4; bar < 40; bar++) {
      expect(part(bar, 'bass'), `bass ${bar}`).not.toBe(part(bar + 1, 'bass'));
    }
  });
  it('develops the hook when it returns', () => {
    const { a, a2 } = SONGS.match.sections;
    expect(a2!.chords).toEqual(a!.chords);
    expect(a2!.melody).not.toEqual(a!.melody);
  });
  it('plays the intro once, then loops the body', () => {
    expect(locate(SONGS.match, 0).name).toBe('intro');
    const body = 8 * 4;
    expect(locate(SONGS.match, 4 + body).name).toBe('a');
  });
});
