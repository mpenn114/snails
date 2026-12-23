// What the bot "knows" and decides: the state a player would see on the TV, and a rough,
// imprecise aim solution. It never sends messages itself; drivers.mjs presses the buttons.
import { decodeEventBatch, decodeSnapshot } from '../../packages/protocol/dist/index.js';

/**
 * Who is holding the controls: imprecision (standard deviations; `guess` is the relative error
 * in judging a distance) and the time to think and react (ms). Pick with HUMAN_PROFILE.
 */
export const PROFILES = {
  casual: {
    facing: 0.06,
    angle: 0.05,
    power: 0.05,
    guess: 0.25,
    think: [1500, 3500],
    react: [350, 900],
  },
  sharp: {
    facing: 0.02,
    angle: 0.02,
    power: 0.02,
    guess: 0.08,
    think: [500, 1000],
    react: [150, 350],
  },
};
export const profile = PROFILES[process.env.HUMAN_PROFILE] ?? PROFILES.casual;

export const gauss = (sd) =>
  sd * Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
export const between = (a, b) => a + Math.random() * (b - a);
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
/** The facing that points from one position to another (facing 0 = +x, -z is positive). */
export const bearing = (from, to) => Math.atan2(-(to.z - from.z), to.x - from.x);
export const flatDistance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** Follows the TV's messages: match, snails, turns. `onEvent` sees every simulation event. */
export function createWorld(frames, onEvent) {
  const w = { match: null, snap: null, turn: null, turns: 0, ended: null, players: [] };
  w.teamOf = new Map();
  let read = 0;
  w.update = () => {
    for (; read < frames.length; read++) handle(w, frames[read], onEvent);
    return w;
  };
  w.snail = (id) => w.snap?.snails.find((s) => s.id === id);
  w.living = () => (w.snap?.snails ?? []).filter((s) => s.state !== 'dead' && s.health > 0);
  return w;
}

function handle(w, m, onEvent) {
  if (m.type === 'lobbyState') w.players = m.players;
  else if (m.type === 'matchStarted') {
    w.match = m;
    for (const t of m.teams) for (const s of t.snails) w.teamOf.set(s.id, t.id);
  } else if (m.type === 'snapshot') w.snap = decodeSnapshot(m);
  else if (m.type === 'turnStart') {
    // The server repeats it when a client resyncs: one turn per change of snail.
    if (m.snailId !== w.turn?.snailId) w.turns++;
    w.turn = m;
  } else if (m.type === 'eventBatch')
    for (const e of decodeEventBatch(m)) {
      if (e.type === 'matchEnded' && e.status !== 'playing') w.ended = e;
      // Where the last bang was: the player watches it.
      if (e.type === 'explosion') w.impact = e.position;
      onEvent(e, w);
    }
}

/** Range of a full-power lob on flat ground, as a player learns it (m). */
const FULL_RANGE = 40;
/** The elevation a casual player lobs at (radians). */
const LOB = Math.PI / 4;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** A player's memory of what worked: corrections per target, learned from where shots fell. */
export function createRanging() {
  const memory = new Map();
  return {
    /** A first guess from the look of the distance, or the last shot corrected. */
    aim(targetId, from, to) {
      const fix = memory.get(targetId) ?? {
        power: Math.sqrt(flatDistance(from, to) / FULL_RANGE) * (1 + gauss(profile.guess / 2)),
        yaw: 0,
      };
      memory.set(targetId, fix);
      return { angle: LOB, power: clamp(fix.power, 0.12, 1), yaw: bearing(from, to) + fix.yaw };
    },
    /** The shot came down at `impact`: go longer or shorter, more left or right. */
    saw(targetId, from, to, impact) {
      const fix = memory.get(targetId);
      if (!fix) return;
      const fell = Math.max(2, flatDistance(from, impact));
      fix.power *= clamp(Math.sqrt(flatDistance(from, to) / fell), 0.75, 1.3);
      fix.yaw += 0.7 * wrap(bearing(from, to) - bearing(from, impact));
    },
  };
}
