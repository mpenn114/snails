/** Renders one cue into a mixer at a given time (used live and by the offline preview). */
import type { Kit } from './kit.js';
import type { Mixer } from './mixer.js';
import type { CueRequest } from './recipes.js';
import { duckFor, soundFor } from './sounds.js';
import type { Playing } from './voice-pool.js';

/** Per-sound output: gain, stereo position and reverb send. */
function channel(
  ac: BaseAudioContext,
  mixer: Mixer,
  bus: AudioNode,
  verb: number,
  pan: number | undefined,
): GainNode {
  const input = ac.createGain();
  let node: AudioNode = input;
  if (pan && typeof ac.createStereoPanner === 'function') {
    const p = ac.createStereoPanner();
    p.pan.value = Math.min(1, Math.max(-1, pan));
    node.connect(p);
    node = p;
  }
  node.connect(bus);
  if (verb > 0 && mixer.send) {
    const s = ac.createGain();
    s.gain.value = verb;
    node.connect(s);
    s.connect(mixer.send);
  }
  return input;
}

/**
 * Schedules a cue.
 * @param ac context
 * @param mixer destination mixer
 * @param req the cue
 * @param at context time to start
 * @param rand random source
 * @returns the live sound, for the voice limiter
 */
export function renderCue(
  ac: BaseAudioContext,
  mixer: Mixer,
  req: CueRequest,
  at: number,
  rand: () => number = Math.random,
): Playing {
  const design = soundFor(req.id);
  const out = channel(ac, mixer, mixer.input(design.bus), design.verb, req.pan);
  const t = at + (req.delay ?? 0);
  const k: Kit = { ac, out, t, rand, end: t };
  design.build(k, req);
  const duck = duckFor(req);
  if (duck) mixer.duck(duck.amount, t, duck.release);
  return {
    priority: design.priority,
    end: k.end,
    kill: () => {
      out.gain.setValueAtTime(1, ac.currentTime);
      out.gain.linearRampToValueAtTime(0, ac.currentTime + 0.04);
    },
  };
}
