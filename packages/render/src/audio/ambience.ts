/** Garden ambience: breeze tied to the wind, lapping water and passing birds. */
import { noiseBufferFor } from './buffers.js';
import { between, hiss, tone, type Kit } from './kit.js';
import type { Mixer } from './mixer.js';

/** A continuous bed; `tick` sprinkles birds and water laps. */
export interface Ambience {
  /** Wind strength 0 (calm) .. 1 (storm). */
  setWind(v: number): void;
  /** Schedules one-shot details up to `horizon` seconds ahead. */
  tick(horizon?: number): void;
  stop(): void;
}

/** A two-to-five note chirp in one of three bird styles. */
export function birdChirp(k: Kit): void {
  const style = Math.floor(k.rand() * 3);
  const base = between(k, 2400, 4200);
  const count = 2 + Math.floor(k.rand() * 4);
  for (let i = 0; i < count; i++) {
    const up = style === 1 ? 0.75 : 1.3;
    const f = style === 2 ? base * (i % 2 ? 0.8 : 1) : base * between(k, 0.92, 1.08);
    tone(k, {
      at: i * (style === 2 ? 0.14 : 0.09),
      f,
      to: f * up,
      dur: 0.07,
      g: 0.09,
      attack: 0.015,
    });
  }
}

/** One little wave slapping the shore. */
export function waterLap(k: Kit): void {
  const f = between(k, 350, 800);
  hiss(k, {
    dur: between(k, 0.7, 1.3),
    attack: 0.35,
    g: 0.12,
    filter: { type: 'bandpass', f, to: f * 1.8, q: 1.4 },
  });
}

/**
 * Starts the ambience on the ambience bus.
 * @param ac context
 * @param mixer mixer
 * @param rand random source
 */
export function createAmbience(
  ac: BaseAudioContext,
  mixer: Mixer,
  rand: () => number = Math.random,
): Ambience {
  const out = ac.createGain();
  out.connect(mixer.input('ambience'));
  out.gain.setValueAtTime(0.0001, ac.currentTime);
  out.gain.linearRampToValueAtTime(1, ac.currentTime + 2);
  const src = ac.createBufferSource();
  src.buffer = noiseBufferFor(ac);
  src.loop = true;
  const band = ac.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = 350;
  band.Q.value = 0.6;
  const level = ac.createGain();
  level.gain.value = 0.05;
  src.connect(band);
  band.connect(level);
  level.connect(out);
  src.start();
  // Slow gusting: an LFO on the breeze level.
  const lfo = ac.createOscillator();
  const depth = ac.createGain();
  lfo.frequency.value = 0.13;
  depth.gain.value = 0.02;
  lfo.connect(depth);
  depth.connect(level.gain);
  lfo.start();
  let nextBird = ac.currentTime + 1.5;
  let nextLap = ac.currentTime + 0.5;
  const at = (t: number): Kit => ({ ac, out, t, rand, end: t });
  return {
    setWind(v) {
      const w = Math.min(1, Math.max(0, v));
      level.gain.setTargetAtTime(0.025 + w * 0.15, ac.currentTime, 1);
      band.frequency.setTargetAtTime(280 + w * 650, ac.currentTime, 1);
      depth.gain.setTargetAtTime(0.012 + w * 0.09, ac.currentTime, 1);
    },
    tick(horizon = 0.5) {
      const until = ac.currentTime + horizon;
      nextBird = Math.max(nextBird, ac.currentTime);
      nextLap = Math.max(nextLap, ac.currentTime);
      while (nextBird < until) {
        birdChirp(at(nextBird));
        nextBird += 2.5 + rand() * 6;
      }
      while (nextLap < until) {
        waterLap(at(nextLap));
        nextLap += 1.1 + rand() * 1.6;
      }
    },
    stop() {
      out.gain.linearRampToValueAtTime(0.0001, ac.currentTime + 0.6);
      src.stop(ac.currentTime + 0.65);
      lfo.stop(ac.currentTime + 0.65);
    },
  };
}
