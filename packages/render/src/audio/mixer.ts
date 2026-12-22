/** The mixing desk: four buses into glue compression, a safety clipper, and a reverb send. */
import { impulseResponse } from './buffers.js';

/** Mix buses, each with its own persisted volume. */
export const BUS_NAMES = ['music', 'sfx', 'voice', 'ambience'] as const;
/** One mix bus. */
export type BusName = (typeof BUS_NAMES)[number];
/** Volume per bus, 0..1. */
export type BusLevels = Record<BusName, number>;

/** Default bus volumes. */
export const DEFAULT_LEVELS: Readonly<BusLevels> = {
  music: 0.8,
  sfx: 1,
  voice: 0.9,
  ambience: 0.7,
};

/** Fixed gain staging per bus, chosen from offline loudness measurements. */
export const BUS_TRIM: Readonly<BusLevels> = { music: 0.55, sfx: 1.05, voice: 0.9, ambience: 0.75 };

/** Largest absolute sample the final stage lets through. */
export const CEILING = 0.96;

/** The graph one engine plays into. */
export interface Mixer {
  /** Input node of a bus. */
  input(bus: BusName): AudioNode;
  /** Reverb send input, or undefined on cheap devices. */
  send: AudioNode | undefined;
  setMaster(v: number): void;
  setLevel(bus: BusName, v: number): void;
  /** Dips the music by `amount` (0..1) at time `at`, recovering over `release` seconds. */
  duck(amount: number, at: number, release: number): void;
}

/** Soft-knee clip curve: linear up to 0.75, then bending into {@link CEILING}. */
export function clipCurve(points = 2049): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(points);
  const knee = 0.75;
  const room = CEILING - knee;
  for (let i = 0; i < points; i++) {
    const x = (i / (points - 1)) * 2 - 1;
    const a = Math.abs(x);
    const y = a <= knee ? a : knee + room * Math.tanh((a - knee) / room);
    curve[i] = Math.sign(x) * y;
  }
  return curve;
}

/** Compressor then clipper into the destination; returns the node to feed. */
function masterChain(ac: BaseAudioContext, master: GainNode): void {
  let node: AudioNode = master;
  if (typeof ac.createDynamicsCompressor === 'function') {
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 10;
    comp.ratio.value = 4;
    comp.attack.value = 0.006;
    comp.release.value = 0.2;
    node.connect(comp);
    node = comp;
  }
  // The compressor applies make-up gain of its own; take it back before the clipper.
  const trim = ac.createGain();
  trim.gain.value = 0.75;
  node.connect(trim);
  node = trim;
  if (typeof ac.createWaveShaper === 'function') {
    const clip = ac.createWaveShaper();
    clip.curve = clipCurve();
    node.connect(clip);
    node = clip;
  }
  node.connect(ac.destination);
}

function reverbSend(ac: BaseAudioContext, master: AudioNode): AudioNode | undefined {
  if (typeof ac.createConvolver !== 'function') return undefined;
  const send = ac.createGain();
  const verb = ac.createConvolver();
  const wet = ac.createGain();
  verb.buffer = impulseResponse(ac, 1.5);
  wet.gain.value = 0.5;
  send.connect(verb);
  verb.connect(wet);
  wet.connect(master);
  return send;
}

/**
 * Builds the mix graph.
 * @param ac context (live or offline)
 * @param opts `reverb: false` skips the convolver (phones)
 */
export function createMixer(ac: BaseAudioContext, opts: { reverb?: boolean } = {}): Mixer {
  const master = ac.createGain();
  masterChain(ac, master);
  const levels: BusLevels = { ...DEFAULT_LEVELS };
  const duckGain = ac.createGain();
  duckGain.connect(master);
  const buses = {} as Record<BusName, GainNode>;
  for (const name of BUS_NAMES) {
    buses[name] = ac.createGain();
    buses[name].gain.value = levels[name] * BUS_TRIM[name];
    buses[name].connect(name === 'music' ? duckGain : master);
  }
  return {
    input: (bus) => buses[bus],
    send: opts.reverb === false ? undefined : reverbSend(ac, master),
    setMaster: (v) => void (master.gain.value = v),
    setLevel: (bus, v) => {
      levels[bus] = v;
      buses[bus].gain.value = v * BUS_TRIM[bus];
    },
    duck: (amount, at, release) => {
      const g = duckGain.gain;
      g.cancelScheduledValues?.(at);
      g.setValueAtTime(1, at);
      g.linearRampToValueAtTime(1 - Math.min(0.85, Math.max(0, amount)), at + 0.04);
      g.linearRampToValueAtTime(1, at + 0.04 + release);
    },
  };
}
