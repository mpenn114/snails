import type { ClientMessage } from '@snails/protocol';
import { createFireCharge, type FireCharge } from '@snails/protocol';
import { needsCharge, type WeaponLike } from '@snails/protocol';
import type { Action } from './bindings';

/** Aim elevation limits (the server clamps to +-90 degrees). */
const MAX_ANGLE = Math.PI / 2 - 0.02;
/** Elevation speed of held keys and sticks, radians per second. */
const AIM_RATE = 1.1;
/** Radians of elevation per dragged pixel. */
const DRAG_AIM = 0.006;
/** Turn input per dragged pixel, and how fast the drag turn fades per tick. */
const DRAG_TURN = 0.06;
const DRAG_DECAY = 0.55;

/** Power a turn starts with when none was set yet. */
const DEFAULT_POWER = 0.6;
/** Power change per second of a held trigger. */
const POWER_RATE = 0.6;

/** What the turn controls need from their surroundings. */
export interface TurnDeps {
  send(m: ClientMessage): void;
  now(): number;
  every(fn: () => void, ms: number): () => void;
  /** The currently selected weapon. */
  weapon(): WeaponLike | undefined;
}

/** Turns held actions and drags into protocol intents for one active turn. */
export interface TurnControls {
  press(a: Action): void;
  release(a: Action): void;
  drag(dx: number, dy: number): void;
  /** Advances held input by `dt` seconds (call about 20 times a second). */
  tick(dt: number): void;
  /** Sends the current aim (turn start, weapon change) so the TV preview shows. */
  announce(): void;
  /** Whether the turn accepts shots and movement. */
  setActive(active: boolean, guided?: boolean): void;
  /** Changes the set power (wheel, triggers). */
  adjust(delta: number): void;
  readonly angle: number;
  /** The set power: what a click or the shoot button fires with. */
  readonly level: number;
  /** Charge level while holding fire, else null. */
  readonly power: number | null;
}

interface State {
  held: Set<Action>;
  angle: number;
  level: number;
  power: number | null;
  dragTurn: number;
  lastMove: string;
  lastSteer: number;
  active: boolean;
  guided: boolean;
}

const turnInput = (s: State): number => {
  const keys = (s.held.has('turnLeft') ? 1 : 0) - (s.held.has('turnRight') ? 1 : 0);
  const v = keys !== 0 ? keys : s.dragTurn;
  return Math.round(Math.max(-1, Math.min(1, v)) * 10) / 10;
};

/** Sends a move or steer intent when the held input changed. */
function syncMove(s: State, deps: TurnDeps): void {
  const turn = turnInput(s);
  if (s.guided) {
    if (turn !== s.lastSteer) deps.send({ type: 'steer', input: -turn });
    s.lastSteer = turn;
    return;
  }
  const fwd = s.held.has('forward') ? 'right' : s.held.has('back') ? 'left' : 'stop';
  const key = `${fwd}:${turn}`;
  if (!s.active || key === s.lastMove) return;
  s.lastMove = key;
  deps.send({ type: 'move', direction: fwd, turn });
}

function makeCharge(s: State, deps: TurnDeps): FireCharge {
  return createFireCharge({
    now: deps.now,
    send: deps.send,
    needsCharge: () => needsCharge(deps.weapon()),
    angle: () => s.angle,
    onCharge: (_a, power) => {
      s.power = power;
    },
    onEnd: () => {
      s.power = null;
    },
    every: deps.every,
  });
}

/** Nothing held, aiming 45 degrees up, not this player's turn. */
function freshState(): State {
  return {
    held: new Set(),
    angle: Math.PI / 4,
    level: DEFAULT_POWER,
    power: null,
    dragTurn: 0,
    lastMove: 'stop:0',
    lastSteer: 0,
    active: false,
    guided: false,
  };
}

/** Changes of elevation and set power, relayed so the TV arc follows. */
function aimers(
  s: State,
  deps: TurnDeps,
  charge: FireCharge,
): { aim(next: number): void; adjust(delta: number): void } {
  const send = (): void => {
    if (!charge.charging) deps.send({ type: 'aim', angle: s.angle, power: s.level });
  };
  return {
    aim: (next) => {
      const angle = Math.max(-MAX_ANGLE, Math.min(MAX_ANGLE, next));
      if (!s.active || angle === s.angle) return;
      s.angle = angle;
      send();
    },
    adjust: (delta) => {
      const level = Math.max(0.05, Math.min(1, s.level + delta));
      if (!s.active || level === s.level) return;
      s.level = level;
      send();
    },
  };
}

/** Fires at once with the set power (utilities and melee take none). */
function shoot(s: State, deps: TurnDeps): void {
  if (needsCharge(deps.weapon())) deps.send({ type: 'aim', angle: s.angle, power: s.level });
  deps.send({ type: 'fire' });
}

/** Held stick, key and trigger input, applied once per tick. */
function held(s: State, plus: Action, minus: Action): number {
  return (s.held.has(plus) ? 1 : 0) - (s.held.has(minus) ? 1 : 0);
}

/**
 * Creates the controls of the local player.
 * @param deps sender, clock and selected weapon
 */
export function createTurnControls(deps: TurnDeps): TurnControls {
  const s = freshState();
  const charge = makeCharge(s, deps);
  const { aim, adjust } = aimers(s, deps, charge);
  return {
    adjust,
    press(a) {
      s.held.add(a);
      if (!s.active) return;
      if (a === 'fire') charge.press();
      if (a === 'cancel') charge.cancel();
      if (a === 'shoot' && !charge.charging) shoot(s, deps);
      if (a === 'jump' || a === 'backflip') deps.send({ type: a });
      if (a === 'endTurn') deps.send({ type: 'endTurn' });
      syncMove(s, deps);
    },
    release(a) {
      s.held.delete(a);
      if (a === 'fire') charge.release();
      syncMove(s, deps);
    },
    drag(dx, dy) {
      if (!s.active) return;
      s.dragTurn = Math.max(-1, Math.min(1, s.dragTurn - dx * DRAG_TURN));
      aim(s.angle - dy * DRAG_AIM);
      syncMove(s, deps);
    },
    tick(dt) {
      const dir = held(s, 'aimUp', 'aimDown');
      const push = held(s, 'powerUp', 'powerDown');
      if (push !== 0) adjust(push * POWER_RATE * dt);
      if (dir !== 0) aim(s.angle + dir * AIM_RATE * dt);
      s.dragTurn = Math.abs(s.dragTurn) < 0.1 ? 0 : s.dragTurn * DRAG_DECAY;
      syncMove(s, deps);
    },
    announce() {
      if (s.active) deps.send({ type: 'aim', angle: s.angle, power: s.level });
    },
    setActive(active, guided = false) {
      if (!active) charge.cancel();
      if (active && !s.active) s.lastMove = 'stop:0';
      s.active = active;
      s.guided = guided;
      if (!guided) s.lastSteer = 0;
    },
    get angle() {
      return s.angle;
    },
    get level() {
      return s.level;
    },
    get power() {
      return s.power;
    },
  };
}
