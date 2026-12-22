/** Schedules the adaptive score bar by bar; mood changes land on bar lines. */
import { arrangeBar, type Instrument } from './arrange.js';
import { INSTRUMENT_VERB, playNote } from './instruments.js';
import type { Kit } from './kit.js';
import type { Mixer } from './mixer.js';
import { SONGS, type Mood } from './songs.js';

/** Beats per bar. */
export const BEATS = 4;

/** The music player. */
export interface Conductor {
  /** Takes effect on the next bar line. */
  setMood(mood: Mood): void;
  mood(): Mood;
  /** 0..3; takes effect on the next bar line. */
  setIntensity(n: number): void;
  /** Schedules any bar starting within `horizon` seconds. */
  tick(horizon?: number): void;
  /** Fades the music out. */
  stop(): void;
}

/** One gain (and reverb send) per instrument so notes share nodes. */
function deskFor(ac: BaseAudioContext, mixer: Mixer, out: AudioNode): (i: Instrument) => AudioNode {
  const desk = new Map<Instrument, GainNode>();
  return (inst) => {
    let g = desk.get(inst);
    if (g) return g;
    g = ac.createGain();
    g.connect(out);
    const verb = INSTRUMENT_VERB[inst];
    if (verb && mixer.send) {
      const s = ac.createGain();
      s.gain.value = verb * 0.5;
      g.connect(s);
      s.connect(mixer.send);
    }
    desk.set(inst, g);
    return g;
  };
}

/**
 * Creates a conductor.
 * @param ac context
 * @param mixer mixer
 * @param rand humanising random source
 */
export function createConductor(
  ac: BaseAudioContext,
  mixer: Mixer,
  rand: () => number = Math.random,
): Conductor {
  const out = ac.createGain();
  out.connect(mixer.input('music'));
  const channel = deskFor(ac, mixer, out);
  let mood: Mood = 'lobby';
  let playing: Mood = 'lobby';
  let intensity = 2;
  let bar = 0;
  let next = ac.currentTime + 0.08;
  const scheduleBar = (): void => {
    if (mood !== playing) {
      playing = mood;
      bar = 0;
    }
    const song = SONGS[playing];
    const beat = 60 / song.bpm;
    for (const n of arrangeBar(song, bar, intensity)) {
      // Human timing: a few milliseconds either side, and uneven velocity.
      const jitter = n.beat === 0 ? 0 : (rand() - 0.5) * 0.014;
      const t = next + n.beat * beat + jitter;
      const k: Kit = { ac, out: channel(n.inst), t, rand, end: t };
      playNote(k, { ...n, vel: n.vel * (0.9 + rand() * 0.2) }, n.len * beat);
    }
    bar++;
    next += BEATS * beat;
  };
  return {
    setMood: (m) => void (mood = m),
    mood: () => mood,
    setIntensity: (n) => void (intensity = Math.min(3, Math.max(0, Math.round(n)))),
    tick(horizon = 0.4) {
      // After a suspended tab, resume from now rather than replaying missed bars.
      if (next < ac.currentTime - 0.05) next = ac.currentTime + 0.05;
      while (next < ac.currentTime + horizon) scheduleBar();
    },
    stop() {
      out.gain.setValueAtTime(1, ac.currentTime);
      out.gain.linearRampToValueAtTime(0, ac.currentTime + 0.5);
    },
  };
}
