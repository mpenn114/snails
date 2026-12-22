/** The band: how each instrument of the arrangement is synthesised. */
import type { BarNote, Instrument } from './arrange.js';
import { bell, hiss, mallet, pluck, tone, type Kit } from './kit.js';
import { midiHz } from './theory.js';

type Play = (k: Kit, f: number, dur: number, vel: number) => void;

const BAND: Readonly<Record<Instrument, Play>> = {
  // Pizzicato bass: a soft string with a sine underneath for weight.
  bass: (k, f, dur, v) => {
    pluck(k, { f, dur: Math.min(1, dur + 0.15), g: 0.5 * v, bright: 0.2 });
    tone(k, { f, dur: Math.min(0.6, dur), g: 0.28 * v, attack: 0.012 });
  },
  uke: (k, f, dur, v) => pluck(k, { f, dur: dur + 0.25, g: 0.17 * v, bright: 0.7 }),
  pad: (k, f, dur, v) => {
    for (const d of [0.997, 1.003]) {
      tone(k, {
        f: f * d,
        wave: 'triangle',
        dur: dur + 0.3,
        attack: Math.min(0.5, dur * 0.3),
        hold: dur * 0.6,
        g: 0.03 * v,
        filter: { type: 'lowpass', f: 1500 },
      });
    }
  },
  whistle: (k, f, dur, v) => {
    const len = Math.max(0.12, dur * 0.95);
    const vib = { rate: 5.6, depth: dur > 0.4 ? 0.012 : 0.004 };
    tone(k, {
      f: f * 0.985,
      to: f,
      sweep: 0.04,
      dur: len,
      g: 0.16 * v,
      attack: 0.03,
      hold: len * 0.65,
      vib,
    });
    tone(k, { f: f * 2, dur: len, g: 0.012 * v, attack: 0.03, hold: len * 0.5 });
    hiss(k, { dur: len, g: 0.02 * v, attack: 0.02, filter: { type: 'bandpass', f, q: 12 } });
  },
  marimba: (k, f, dur, v) => mallet(k, f, 0, 0.26 * v, Math.min(0.9, dur + 0.25)),
  glock: (k, f, dur, v) => bell(k, f, 0, 0.1 * v, Math.min(1.4, dur + 0.5)),
  shaker: (k, _f, _d, v) =>
    hiss(k, { dur: 0.07, attack: 0.018, g: 0.07 * v, filter: { type: 'highpass', f: 6500 } }),
  wood: (k, _f, _d, v) => {
    tone(k, { f: 880, to: 820, dur: 0.06, g: 0.12 * v, wave: 'triangle' });
    hiss(k, { dur: 0.02, g: 0.1 * v, filter: { type: 'bandpass', f: 2200, q: 3 } });
  },
  kick: (k, _f, _d, v) => tone(k, { f: 130, to: 48, sweep: 0.09, dur: 0.22, g: 0.42 * v }),
  brush: (k, _f, _d, v) =>
    hiss(k, {
      dur: 0.16,
      attack: 0.012,
      g: 0.12 * v,
      filter: { type: 'bandpass', f: 2800, q: 0.6 },
    }),
  timp: (k, _f, _d, v) => {
    tone(k, { f: 82, to: 70, dur: 0.6, g: 0.34 * v });
    hiss(k, { dur: 0.2, g: 0.12 * v, filter: { type: 'lowpass', f: 350 } });
  },
};

/** Reverb amount per instrument (percussion and bass stay dry). */
export const INSTRUMENT_VERB: Readonly<Partial<Record<Instrument, number>>> = {
  pad: 0.4,
  whistle: 0.3,
  marimba: 0.25,
  glock: 0.5,
  uke: 0.15,
  timp: 0.3,
};

/**
 * Schedules one arranged note.
 * @param k sound instance whose time is the note start
 * @param n the note
 * @param seconds its duration
 */
export function playNote(k: Kit, n: BarNote, seconds: number): void {
  BAND[n.inst](k, n.midi ? midiHz(n.midi) : 0, seconds, n.vel);
}
