/** Musical stings and interface sounds (all in C major so they sit on top of the music). */
import { bell, hiss, mallet, pluck, tone, vary, type Kit } from './kit.js';

const C5 = 523.25;
/** Frequency `semis` semitones above C5. */
const n = (semis: number): number => C5 * Math.pow(2, semis / 12);

/** Turn start: a bright two-note chime with a sparkle. */
export function turnStart(k: Kit): void {
  bell(k, n(7), 0, 0.28, 0.6);
  bell(k, n(12), 0.12, 0.3, 1);
  mallet(k, n(-5), 0, 0.2, 0.4);
  mallet(k, n(0), 0.12, 0.2, 0.5);
}

/** Countdown tick; pitch climbs as time runs out. */
export function timerWarning(k: Kit, seconds: number | undefined): void {
  const s = Math.min(5, Math.max(1, seconds ?? 5));
  mallet(k, n(12 + (5 - s) * 2), 0, 0.55, 0.15);
  hiss(k, { dur: 0.015, g: 0.2, filter: { type: 'highpass', f: 5000 } });
}

/** Weapon picked: a snappy latch. */
export function weaponSelect(k: Kit): void {
  hiss(k, { dur: 0.02, g: 0.3, filter: { type: 'bandpass', f: 3200, q: 2 } });
  mallet(k, vary(k, n(7), 0.01), 0.01, 0.25, 0.1);
  mallet(k, n(14), 0.06, 0.2, 0.12);
}

/** Soft interface tap. */
export function uiClick(k: Kit): void {
  mallet(k, vary(k, n(12), 0.02), 0, 0.3, 0.08);
}

/** Research queued: a thoughtful pair of plucks. */
export function researchStart(k: Kit): void {
  [-8, -1, -3].forEach((s, i) => pluck(k, { f: n(s), at: i * 0.1, dur: 0.5, g: 0.35 }));
}

/** Research unlocked: harp run into a held bell chord. */
export function researchComplete(k: Kit): void {
  [-12, -8, -5, 0, 4, 7, 12, 16].forEach((s, i) =>
    pluck(k, { f: n(s), at: i * 0.055, dur: 0.8, g: 0.28, bright: 0.8 }),
  );
  [12, 16, 19].forEach((s) => bell(k, n(s), 0.5, 0.14, 1.6));
  hiss(k, { at: 0.45, dur: 1.2, attack: 0.05, g: 0.08, filter: { type: 'highpass', f: 7000 } });
}

/** Zone points scored. */
export function hillScored(k: Kit): void {
  bell(k, n(7), 0, 0.2, 0.4);
  bell(k, n(16), 0.09, 0.22, 0.7);
}

/** A brassy voice for fanfares. */
function brass(k: Kit, f: number, at: number, dur: number, g: number): void {
  for (const d of [1, 1.006]) {
    tone(k, {
      wave: 'sawtooth',
      f: f * d,
      at,
      dur,
      g,
      attack: 0.025,
      hold: dur * 0.55,
      filter: { type: 'lowpass', f: f * 6, to: f * 2.5 },
    });
  }
}

/** Victory fanfare: da-da-da DAAA, with a timpani hit and glitter. */
export function victory(k: Kit): void {
  [0, 0.14, 0.28].forEach((at) => brass(k, n(-5), at, 0.13, 0.12));
  brass(k, n(0), 0.45, 0.35, 0.12);
  brass(k, n(-3), 0.82, 0.2, 0.11);
  [-8, -5, 0, 4].forEach((s) => brass(k, n(s), 1.08, 1.6, 0.075));
  brass(k, n(12), 1.08, 1.6, 0.06);
  tone(k, { at: 1.08, f: n(-36), dur: 1.4, g: 0.5 });
  hiss(k, { at: 1.08, dur: 1.6, g: 0.18, filter: { type: 'highpass', f: 5000 } });
  [24, 19, 28, 31, 36].forEach((s, i) => bell(k, n(s), 1.2 + i * 0.11, 0.07, 0.8));
}

/** Defeat: a sad muted trombone slide. */
export function defeat(k: Kit): void {
  [-5, -6, -7].forEach((s, i) => brass(k, n(s - 12), i * 0.38, 0.34, 0.14));
  tone(k, {
    wave: 'sawtooth',
    at: 1.14,
    f: n(-20),
    to: n(-22),
    dur: 1.2,
    g: 0.17,
    hold: 0.7,
    vib: { rate: 5.5, depth: 0.025 },
    filter: { type: 'lowpass', f: 900, to: 300 },
  });
  mallet(k, n(-32), 1.14, 0.4, 0.8);
}
