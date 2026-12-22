/** Synthesis primitives. A {@link Kit} is one sound instance: an output node and a start time. */
import { noiseBufferFor, NOISE_SECONDS, pluckBuffer } from './buffers.js';

/** One sound being scheduled. */
export interface Kit {
  ac: BaseAudioContext;
  /** Where every node of this sound ends up. */
  out: AudioNode;
  /** Start time on the context clock. */
  t: number;
  /** Random source for pitch and timbre variation. */
  rand: () => number;
  /** Latest scheduled stop time (grows as layers are added). */
  end: number;
}

/** Biquad filter, optionally swept from `f` to `to` over the layer. */
export interface FilterSpec {
  type: BiquadFilterType;
  f: number;
  to?: number;
  q?: number;
}

/** Shared layer fields. Times are seconds relative to the kit start. */
export interface LayerSpec {
  at?: number;
  dur: number;
  /** Peak gain. */
  g: number;
  attack?: number;
  /** Seconds held at peak before the decay starts. */
  hold?: number;
  filter?: FilterSpec;
}

/** Oscillator layer with pitch sweep, vibrato and simple FM. */
export interface ToneSpec extends LayerSpec {
  wave?: OscillatorType;
  f: number;
  to?: number;
  /** Seconds the pitch sweep takes (default: the whole layer). */
  sweep?: number;
  vib?: { rate: number; depth: number };
  fm?: { ratio: number; index: number; decay?: number };
}

const SILENT = 0.0001;

/** Random value in [a, b). */
export function between(k: Kit, a: number, b: number): number {
  return a + (b - a) * k.rand();
}

/** Multiplies a frequency by up to +/- `amount` (a fraction) at random. */
export function vary(k: Kit, v: number, amount = 0.05): number {
  return v * (1 + (k.rand() * 2 - 1) * amount);
}

/** Builds the gain envelope (and filter) that feeds `k.out`; returns the node to connect to. */
function envelope(k: Kit, s: LayerSpec, t0: number): AudioNode {
  const amp = k.ac.createGain();
  const attack = Math.min(s.attack ?? 0.004, s.dur * 0.6);
  const hold = Math.min(s.hold ?? 0, s.dur - attack);
  const peak = Math.max(SILENT, s.g);
  amp.gain.setValueAtTime(SILENT, t0);
  amp.gain.linearRampToValueAtTime(peak, t0 + attack);
  if (hold > 0) amp.gain.setValueAtTime(peak, t0 + attack + hold);
  amp.gain.exponentialRampToValueAtTime(SILENT, t0 + s.dur);
  amp.connect(k.out);
  k.end = Math.max(k.end, t0 + s.dur);
  if (!s.filter) return amp;
  const f = k.ac.createBiquadFilter();
  f.type = s.filter.type;
  f.frequency.setValueAtTime(s.filter.f, t0);
  if (s.filter.to) f.frequency.exponentialRampToValueAtTime(s.filter.to, t0 + s.dur);
  f.Q.value = s.filter.q ?? 0.8;
  f.connect(amp);
  return f;
}

function modulate(k: Kit, s: ToneSpec, osc: OscillatorNode, t0: number): void {
  if (s.vib) {
    const lfo = k.ac.createOscillator();
    const depth = k.ac.createGain();
    lfo.frequency.value = s.vib.rate;
    depth.gain.value = s.f * s.vib.depth;
    lfo.connect(depth);
    depth.connect(osc.frequency);
    lfo.start(t0);
    lfo.stop(t0 + s.dur + 0.02);
  }
  if (s.fm) {
    const mod = k.ac.createOscillator();
    const depth = k.ac.createGain();
    mod.frequency.value = s.f * s.fm.ratio;
    depth.gain.setValueAtTime(s.f * s.fm.index, t0);
    depth.gain.exponentialRampToValueAtTime(1, t0 + (s.fm.decay ?? s.dur));
    mod.connect(depth);
    depth.connect(osc.frequency);
    mod.start(t0);
    mod.stop(t0 + s.dur + 0.02);
  }
}

/** Schedules an oscillator layer. */
export function tone(k: Kit, s: ToneSpec): void {
  const t0 = k.t + (s.at ?? 0);
  const osc = k.ac.createOscillator();
  osc.type = s.wave ?? 'sine';
  osc.frequency.setValueAtTime(s.f, t0);
  if (s.to !== undefined && s.to !== s.f) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, s.to), t0 + (s.sweep ?? s.dur));
  }
  modulate(k, s, osc, t0);
  osc.connect(envelope(k, s, t0));
  osc.start(t0);
  osc.stop(t0 + s.dur + 0.02);
}

/** Schedules a filtered noise layer. */
export function hiss(k: Kit, s: LayerSpec): void {
  const t0 = k.t + (s.at ?? 0);
  const src = k.ac.createBufferSource();
  src.buffer = noiseBufferFor(k.ac);
  src.loop = true;
  src.connect(envelope(k, s, t0));
  src.start(t0, k.rand() * NOISE_SECONDS * 0.9);
  src.stop(t0 + s.dur + 0.02);
}

/** Schedules a Karplus-Strong plucked string. */
export function pluck(k: Kit, s: LayerSpec & { f: number; bright?: number }): void {
  const t0 = k.t + (s.at ?? 0);
  const { buffer, rate } = pluckBuffer(k.ac, s.f, s.bright ?? 0.5);
  const src = k.ac.createBufferSource();
  src.buffer = buffer;
  src.playbackRate.value = rate;
  src.connect(envelope(k, { ...s, attack: s.attack ?? 0.002 }, t0));
  src.start(t0);
  src.stop(t0 + s.dur + 0.02);
}

/** FM bell / glockenspiel strike. */
export function bell(k: Kit, f: number, at: number, g: number, dur = 0.9): void {
  tone(k, { f, at, g, dur, fm: { ratio: 3.51, index: 1.4, decay: dur * 0.4 } });
  tone(k, { f: f * 2.01, at, g: g * 0.25, dur: dur * 0.45 });
}

/** Wooden mallet (marimba) strike: fundamental plus a fast-dying fourth partial. */
export function mallet(k: Kit, f: number, at: number, g: number, dur = 0.55): void {
  tone(k, { f, at, g, dur });
  tone(k, { f: f * 4, at, g: g * 0.22, dur: dur * 0.18, attack: 0.002 });
  hiss(k, { at, g: g * 0.12, dur: 0.012, filter: { type: 'bandpass', f: f * 6, q: 1.5 } });
}
