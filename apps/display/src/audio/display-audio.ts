import { createEventCueMapper, heartbeatIntervalMs } from '@snails/render';
import type { CueRequest, EventCueMapper, FlightState, MusicMood } from '@snails/render';
import { decodeEventBatch, decodeSnapshot } from '@snails/protocol';
import type { ServerMessage } from '@snails/protocol';
import type { SimEvent } from '@snails/core';
import { snailVoices, type Point } from './snail-voices';

/** The slice of the shared synth the director drives (tests inject a fake). */
export interface CuePort {
  play(req: CueRequest): void;
  startMusic(): void;
  stopMusic(): void;
  setMood(mood: MusicMood): void;
  setIntensity(n: number): void;
  startAmbience(): void;
  stopAmbience(): void;
  setWind(v: number): void;
  syncFlights(states: readonly FlightState[]): void;
}

/** Turn clock warnings start below this many ms remaining. */
export const WARN_BELOW_MS = 5000;

/** The music turns tense below this many ms remaining. */
export const TENSE_BELOW_MS = 10000;

/** The active snail must move this far (m) horizontally between snapshots to squelch. */
export const CRAWL_STEP_M = 0.04;

/** Horizontal metres from the middle of the action to a hard-panned sound. */
const PAN_WIDTH_M = 25;

/** Music intensity per turn phase: intro, action, fire, resolve, retreat, settle. */
const PHASE_INTENSITY = [1, 2, 3, 3, 2, 1];

/** Maps server messages to cues, the score, ambience, voices and the low-health heartbeat. */
export interface DisplayAudio {
  /** Feed every server message. */
  handle(msg: ServerMessage): void;
  /** Call on a timer (about every 100 ms); plays the heartbeat when it is due. */
  tick(nowMs: number): void;
}

interface State {
  activeSnail: string | null;
  activeHealth: number;
  positions: Map<string, Point>;
  centreX: number;
  lastPos: Point | null;
  lastWarnSec: number;
  sudden: boolean;
  over: boolean;
}

const fresh = (): State => ({
  activeSnail: null,
  activeHealth: Infinity,
  positions: new Map(),
  centreX: 0,
  lastPos: null,
  lastWarnSec: Infinity,
  sudden: false,
  over: false,
});

const panFor = (s: State, x: number): number =>
  Math.max(-0.8, Math.min(0.8, (x - s.centreX) / PAN_WIDTH_M));

/** Where an event happened, if it says or names a snail we can see. */
function eventX(s: State, e: SimEvent): number | undefined {
  if ('position' in e) return e.position.x;
  return 'snailId' in e && e.snailId ? s.positions.get(e.snailId)?.x : undefined;
}

type Msg<T extends ServerMessage['type']> = Extract<ServerMessage, { type: T }>;

function onSnapshot(port: CuePort, s: State, msg: Msg<'snapshot'>): void {
  const snap = decodeSnapshot(msg);
  const alive = snap.snails.filter((n) => n.state !== 'dead');
  s.positions = new Map(alive.map((n) => [n.id, n.position]));
  if (alive.length) s.centreX = alive.reduce((a, n) => a + n.position.x, 0) / alive.length;
  const me = snap.snails.find((n) => n.id === s.activeSnail);
  s.activeHealth = me?.health ?? Infinity;
  const at = me?.state === 'grounded' ? me.position : null;
  if (at && s.lastPos && Math.hypot(at.x - s.lastPos.x, at.z - s.lastPos.z) >= CRAWL_STEP_M) {
    port.play({ id: 'squelch', pan: panFor(s, at.x) });
  }
  s.lastPos = at;
  port.setWind((msg.wind[0] ?? 0) / 10000);
  port.setIntensity(snap.projectiles.length ? 3 : (PHASE_INTENSITY[msg.turn[2]] ?? 2));
  port.syncFlights(
    snap.projectiles.map((p) => ({
      id: p.id,
      weaponId: p.weaponId,
      pan: panFor(s, p.position.x),
      vy: p.velocity.y,
      speed: Math.hypot(p.velocity.x, p.velocity.y, p.velocity.z),
    })),
  );
}

function onEvents(port: CuePort, s: State, mapper: EventCueMapper, events: SimEvent[]): void {
  for (const e of events) {
    const x = eventX(s, e);
    const pan = x === undefined ? {} : { pan: panFor(s, x) };
    for (const c of mapper.map([e])) port.play({ ...c, ...pan });
    if (e.type === 'suddenDeathStarted') {
      s.sudden = true;
      port.setMood('sudden');
    } else if (e.type === 'matchEnded' && e.status !== 'playing') {
      s.over = true;
      port.setMood('victory');
      port.syncFlights([]);
    }
  }
  const scene = { positions: s.positions, activeSnail: s.activeSnail, rand: Math.random };
  for (const v of snailVoices(events, scene)) {
    const p = s.positions.get(v.snailId ?? '');
    port.play(p ? { ...v, pan: panFor(s, p.x) } : v);
  }
}

function onTimer(port: CuePort, s: State, remainingMs: number): void {
  if (!s.over && !s.sudden) port.setMood(remainingMs < TENSE_BELOW_MS ? 'tense' : 'match');
  const sec = Math.ceil(remainingMs / 1000);
  if (remainingMs <= 0 || remainingMs >= WARN_BELOW_MS || sec >= s.lastWarnSec) return;
  s.lastWarnSec = sec;
  port.play({ id: 'timerWarning', seconds: sec });
}

/**
 * Creates the display audio director.
 * @param port cue sink
 * @param mapper event mapper (default: no shell materials)
 */
export function createDisplayAudio(
  port: CuePort,
  mapper: EventCueMapper = createEventCueMapper(),
): DisplayAudio {
  let s = fresh();
  let nextBeat = 0;
  const begin = (mood: MusicMood): void => {
    s = fresh();
    port.syncFlights([]);
    port.setMood(mood);
    port.setIntensity(2);
    port.startMusic();
    port.startAmbience();
  };
  const handle = (msg: ServerMessage): void => {
    switch (msg.type) {
      case 'matchStarted':
        return begin('match');
      case 'lobbyState':
        if (msg.phase === 'lobby') begin('lobby');
        return;
      case 'turnStart':
        s.activeSnail = msg.snailId;
        s.lastPos = null;
        s.lastWarnSec = Infinity;
        if (!s.over) port.setMood(s.sudden ? 'sudden' : 'match');
        return;
      case 'snapshot':
        return onSnapshot(port, s, msg);
      case 'turnTimer':
        return onTimer(port, s, msg.remainingMs);
      case 'eventBatch':
        return onEvents(port, s, mapper, decodeEventBatch(msg) as unknown as SimEvent[]);
      default:
        return;
    }
  };
  const tick = (nowMs: number): void => {
    const every = heartbeatIntervalMs(s.activeHealth);
    if (every === null || s.over || nowMs < nextBeat) return;
    nextBeat = nowMs + every;
    port.play({ id: 'heartbeat' });
  };
  return { handle, tick };
}
