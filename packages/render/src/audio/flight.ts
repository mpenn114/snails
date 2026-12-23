/** Sustained in-flight sounds that follow live projectiles (whistle, hiss, grind, buzz). */
import { noiseBufferFor } from './buffers.js';
import type { Mixer } from './mixer.js';

/** What the director knows about a projectile this frame. */
export interface FlightState {
  id: string;
  weaponId: string;
  /** Stereo position -1..1. */
  pan: number;
  /** Vertical velocity, m/s. */
  vy: number;
  speed: number;
}

/** Sound families. */
export type FlightKind =
  'whistle' | 'rocket' | 'grind' | 'buzz' | 'rumble' | 'swirl' | 'flutter' | 'tick';

const KINDS: Readonly<Record<string, FlightKind>> = {
  'base:radula-missile': 'rocket',
  'base:shell-drill': 'grind',
  'base:beetle-barrage': 'buzz',
  'base:pebble-roller': 'rumble',
  'base:conker': 'rumble',
  'base:conker-splitter': 'rumble',
  'base:dew-whirl': 'swirl',
  'base:lettuce-wall': 'flutter',
  'base:frost-lettuce': 'flutter',
  'base:egg-timer': 'tick',
  'base:boom-radish': 'tick',
};

/**
 * The family a weapon's projectile sounds like.
 * @param weaponId weapon id
 */
export function flightKind(weaponId: string): FlightKind {
  return KINDS[weaponId] ?? 'whistle';
}

/**
 * Pitch of a flight sound: lobbed shells whistle down as they fall.
 * @param kind family
 * @param s projectile state
 */
export function flightPitch(kind: FlightKind, s: Pick<FlightState, 'vy' | 'speed'>): number {
  const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
  if (kind === 'whistle') return clamp(1100 + s.vy * 45, 450, 1900);
  if (kind === 'rocket') return clamp(600 + s.speed * 40, 500, 2400);
  if (kind === 'grind') return 120;
  if (kind === 'buzz') return 170;
  if (kind === 'swirl') return clamp(600 + s.vy * 30, 300, 1400);
  if (kind === 'flutter') return clamp(2200 + s.vy * 60, 1200, 3600);
  if (kind === 'tick') return 2100;
  return clamp(150 + s.speed * 20, 120, 500);
}

interface Loop {
  kind: FlightKind;
  src: AudioScheduledSourceNode;
  extra: AudioScheduledSourceNode | undefined;
  param: AudioParam;
  amp: GainNode;
  pan: StereoPannerNode | undefined;
}

const LEVEL: Readonly<Record<FlightKind, number>> = {
  whistle: 0.07,
  rocket: 0.2,
  grind: 0.14,
  buzz: 0.1,
  rumble: 0.35,
  swirl: 0.3,
  flutter: 0.12,
  tick: 0.09,
};

/** Noise-based families and their filter type. */
const NOISE_FILTER: Readonly<Partial<Record<FlightKind, BiquadFilterType>>> = {
  rocket: 'bandpass',
  rumble: 'lowpass',
  swirl: 'bandpass',
  flutter: 'bandpass',
};

/** LFO rate (Hz) and depth (Hz) of the pitch or filter wobble. */
const WOBBLE: Readonly<Partial<Record<FlightKind, readonly [number, number]>>> = {
  whistle: [7, 14],
  grind: [47, 30],
  buzz: [33, 30],
  swirl: [5, 260],
  flutter: [19, 900],
  tick: [6, 500],
};

function wobble(ac: BaseAudioContext, rate: number, depth: number, to: AudioParam): OscillatorNode {
  const lfo = ac.createOscillator();
  const g = ac.createGain();
  lfo.frequency.value = rate;
  g.gain.value = depth;
  lfo.connect(g);
  g.connect(to);
  lfo.start();
  return lfo;
}

function buildLoop(ac: BaseAudioContext, out: AudioNode, kind: FlightKind): Loop {
  const amp = ac.createGain();
  const pan = typeof ac.createStereoPanner === 'function' ? ac.createStereoPanner() : undefined;
  amp.gain.setValueAtTime(0.0001, ac.currentTime);
  amp.gain.linearRampToValueAtTime(LEVEL[kind], ac.currentTime + 0.15);
  if (pan) {
    amp.connect(pan);
    pan.connect(out);
  } else amp.connect(out);
  const filter = ac.createBiquadFilter();
  filter.connect(amp);
  const wob = WOBBLE[kind];
  const noise = NOISE_FILTER[kind];
  if (noise) {
    const src = ac.createBufferSource();
    src.buffer = noiseBufferFor(ac);
    src.loop = true;
    filter.type = noise;
    filter.Q.value = kind === 'swirl' ? 4 : 1.4;
    src.connect(filter);
    src.start();
    const extra = wob ? wobble(ac, wob[0], wob[1], filter.frequency) : undefined;
    return { kind, src, extra, param: filter.frequency, amp, pan };
  }
  const osc = ac.createOscillator();
  osc.type = kind === 'whistle' ? 'sine' : kind === 'tick' ? 'square' : 'sawtooth';
  filter.type = 'lowpass';
  filter.frequency.value = kind === 'whistle' || kind === 'tick' ? 4000 : 1400;
  osc.connect(filter);
  osc.start();
  const extra = wob ? wobble(ac, wob[0], wob[1], osc.frequency) : undefined;
  return { kind, src: osc, extra, param: osc.frequency, amp, pan };
}

function stopLoop(ac: BaseAudioContext, l: Loop): void {
  const end = ac.currentTime + 0.08;
  l.amp.gain.linearRampToValueAtTime(0.0001, end);
  l.src.stop(end);
  l.extra?.stop(end);
}

/** Keeps one looping voice per live projectile. */
export interface Flights {
  sync(states: readonly FlightState[]): void;
  stopAll(): void;
}

/**
 * Creates the flight-sound manager.
 * @param ac context
 * @param mixer mixer
 * @param max simultaneous loops (swarms share)
 */
export function createFlights(ac: BaseAudioContext, mixer: Mixer, max = 4): Flights {
  const loops = new Map<string, Loop>();
  const sync = (states: readonly FlightState[]): void => {
    const seen = new Set<string>();
    for (const s of states) {
      let l = loops.get(s.id);
      if (!l) {
        if (loops.size >= max) continue;
        l = buildLoop(ac, mixer.input('sfx'), flightKind(s.weaponId));
        loops.set(s.id, l);
      }
      seen.add(s.id);
      l.param.setTargetAtTime(flightPitch(l.kind, s), ac.currentTime, 0.08);
      if (l.pan) l.pan.pan.value = Math.min(1, Math.max(-1, s.pan));
    }
    for (const [id, l] of loops) {
      if (seen.has(id)) continue;
      stopLoop(ac, l);
      loops.delete(id);
    }
  };
  return { sync, stopAll: () => sync([]) };
}
