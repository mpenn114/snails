/** The live engine: lazy autoplay-safe context, mixer, voice limit, music, ambience, flights. */
import { createAmbience, type Ambience } from './ambience.js';
import { createConductor, type Conductor } from './conductor.js';
import { createFlights, type Flights, type FlightState } from './flight.js';
import { createMixer, type BusLevels, type BusName, type Mixer } from './mixer.js';
import { renderCue } from './player.js';
import type { CueId, CueRequest } from './recipes.js';
import type { Mood } from './songs.js';
import { soundFor } from './sounds.js';
import { createVoicePool } from './voice-pool.js';

/** Window subset holding the (possibly prefixed) AudioContext constructor. */
export interface AudioWindow {
  AudioContext?: new () => AudioContext;
  webkitAudioContext?: new () => AudioContext;
}

/**
 * Context factory using `AudioContext` or Safari's prefixed constructor; undefined when neither exists.
 * @param win the window
 */
export function audioContextFactory(win: AudioWindow): (() => AudioContext) | undefined {
  const Ctor = win.AudioContext ?? win.webkitAudioContext;
  return Ctor ? () => new Ctor() : undefined;
}

/** Options for {@link createSynth}. */
export interface SynthOptions {
  /** Context factory; undefined means Web Audio is missing (everything no-ops). */
  createContext: (() => AudioContext) | undefined;
  muted?: boolean;
  /** Master volume 0..1. */
  volume?: number;
  /** Per-bus volumes. */
  levels?: Partial<BusLevels>;
  /** Maximum simultaneously sounding cues. */
  maxVoices?: number;
  /** False skips the reverb (phones). */
  reverb?: boolean;
}

/** Shared audio engine. Every method is safe to call at any time. */
export interface Synth {
  /** Creates/resumes the context; call synchronously from a user gesture. */
  unlock(): void;
  /** True once the context is running. */
  isUnlocked(): boolean;
  /** Plays a cue now (no-op while muted, locked or unsupported). */
  play(req: CueRequest): void;
  /** Starts the adaptive score (idempotent). */
  startMusic(): void;
  stopMusic(): void;
  setMood(mood: Mood): void;
  /** Music intensity layers 0..3. */
  setIntensity(n: number): void;
  startAmbience(): void;
  stopAmbience(): void;
  /** Wind strength 0..1. */
  setWind(v: number): void;
  /** Projectiles currently in the air. */
  syncFlights(states: readonly FlightState[]): void;
  setMuted(m: boolean): void;
  isMuted(): boolean;
  setVolume(v: number): void;
  getVolume(): number;
  setBusLevel(bus: BusName, v: number): void;
  /** Cues currently sounding. */
  voices(): number;
  dispose(): void;
}

interface Rig {
  ac: AudioContext;
  mixer: Mixer;
  flights: Flights;
}

const clamp01 = (v: number): number => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);

/** Builds the graph and plays the silent buffer that unlocks iOS output. */
function buildRig(ac: AudioContext, opts: SynthOptions): Rig {
  const mixer = createMixer(ac, { reverb: opts.reverb });
  for (const [bus, v] of Object.entries(opts.levels ?? {})) {
    mixer.setLevel(bus as BusName, clamp01(v));
  }
  const p = ac.createBufferSource();
  p.buffer = ac.createBuffer(1, 1, 22050);
  p.connect(ac.destination);
  p.start(0);
  return { ac, mixer, flights: createFlights(ac, mixer) };
}

/** What should be playing, remembered while locked or muted. */
interface Wanted {
  music: boolean;
  ambience: boolean;
  mood: Mood;
  intensity: number;
  wind: number;
}

/** The long-running layers: keeps conductor and ambience in step with what is wanted. */
function createBeds(rig: () => Rig | undefined, audible: () => boolean) {
  const want: Wanted = { music: false, ambience: false, mood: 'lobby', intensity: 2, wind: 0.2 };
  let conductor: Conductor | undefined;
  let ambience: Ambience | undefined;
  let timer: ReturnType<typeof setInterval> | undefined;
  const tick = (): void => {
    const r = rig();
    if (!r || !audible()) return;
    try {
      if (want.music && !conductor) conductor = createConductor(r.ac, r.mixer);
      if (want.ambience && !ambience) ambience = createAmbience(r.ac, r.mixer);
      conductor?.setMood(want.mood);
      conductor?.setIntensity(want.intensity);
      conductor?.tick();
      ambience?.setWind(want.wind);
      ambience?.tick();
    } catch {
      /* audio unavailable */
    }
  };
  const run = (): void => {
    const on = want.music || want.ambience;
    if (on && timer === undefined) timer = setInterval(tick, 100);
    if (!on && timer !== undefined) {
      clearInterval(timer);
      timer = undefined;
    }
    tick();
  };
  return {
    want,
    run,
    music(on: boolean): void {
      want.music = on;
      if (!on) {
        conductor?.stop();
        conductor = undefined;
      }
      run();
    },
    ambience(on: boolean): void {
      want.ambience = on;
      if (!on) {
        ambience?.stop();
        ambience = undefined;
      }
      run();
    },
  };
}

/** Cue player with cooldowns and the polyphony limit. */
function createCues(maxVoices: number) {
  const pool = createVoicePool(maxVoices);
  const last = new Map<CueId, number>();
  return {
    count: (now: number): number => pool.count(now),
    play(r: Rig, req: CueRequest): void {
      const now = r.ac.currentTime;
      const { cooldown, priority } = soundFor(req.id);
      if (now - (last.get(req.id) ?? -Infinity) < cooldown) return;
      if (!pool.admit(priority, now)) return;
      last.set(req.id, now);
      pool.add(renderCue(r.ac, r.mixer, req, now));
    },
  };
}

/**
 * Creates the shared synth engine. Never throws: every Web Audio failure degrades to silence.
 * @param opts engine options
 */
export function createSynth(opts: SynthOptions): Synth {
  let rig: Rig | undefined;
  let muted = opts.muted ?? false;
  let volume = clamp01(opts.volume ?? 0.8);
  const cues = createCues(opts.maxVoices ?? 24);
  const running = (): boolean => !!rig && String(rig.ac.state) === 'running';
  const beds = createBeds(
    () => rig,
    () => !muted && running(),
  );
  const applyMaster = (): void => rig?.mixer.setMaster(muted ? 0 : volume);
  const guard = (fn: (r: Rig) => void): void => {
    try {
      if (rig && rig.ac.state !== 'closed') fn(rig);
    } catch {
      /* audio unavailable */
    }
  };
  const unlock = (): void => {
    try {
      if (!rig && opts.createContext) {
        rig = buildRig(opts.createContext(), opts);
        applyMaster();
      }
      if (rig && !running() && rig.ac.state !== 'closed') {
        void Promise.resolve(rig.ac.resume()).catch(() => undefined);
      }
    } catch {
      /* audio unavailable */
    }
  };
  return {
    unlock,
    isUnlocked: running,
    play: (req) => {
      if (muted || !rig) return;
      if (!running()) unlock();
      guard((r) => cues.play(r, req));
    },
    startMusic: () => beds.music(true),
    stopMusic: () => beds.music(false),
    setMood: (m) => void (beds.want.mood = m),
    setIntensity: (n) => void (beds.want.intensity = n),
    startAmbience: () => beds.ambience(true),
    stopAmbience: () => beds.ambience(false),
    setWind: (v) => void (beds.want.wind = clamp01(v)),
    syncFlights: (s) => guard((r) => r.flights.sync(muted || !running() ? [] : s)),
    setMuted: (m) => void ((muted = m), applyMaster()),
    isMuted: () => muted,
    setVolume: (v) => void ((volume = clamp01(v)), applyMaster()),
    getVolume: () => volume,
    setBusLevel: (bus, v) => guard((r) => r.mixer.setLevel(bus, clamp01(v))),
    voices: () => (rig ? cues.count(rig.ac.currentTime) : 0),
    dispose: () => {
      beds.music(false);
      beds.ambience(false);
      void Promise.resolve(rig?.ac.close()).catch(() => undefined);
      rig = undefined;
    },
  };
}
