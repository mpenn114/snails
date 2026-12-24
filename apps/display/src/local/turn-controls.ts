import type { ClientMessage } from '@snails/protocol';
import { createFireCharge, type FireCharge } from '@snails/protocol';
import { needsCharge, type WeaponLike } from '@snails/protocol';
import type { Action } from './bindings';

/** Aim elevation limits (the server clamps to +-90 degrees). */
const MAX_ANGLE = Math.PI / 2 - 0.02;
/** A turn's aim starts nearly flat: a hard, straight throw is the normal shot. */
const START_ANGLE = (8 * Math.PI) / 180;
/** Elevation speed of held keys and sticks, radians per second. */
const AIM_RATE = 1.1;
/** Radians of elevation per dragged pixel. */
const DRAG_AIM = 0.006;
/** Radians of yaw per dragged pixel, and the turn speed of held keys and sticks (rad/s). */
const DRAG_YAW = 0.006;
const YAW_RATE = 1.8;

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
  /** The active snail's yaw as the server has it. */
  facing?(): number | undefined;
  /** A shot left at this power. */
  fired?(power: number): void;
  /** Whether rock at point blank stops the current shot. */
  blocked?(): boolean;
  /** A click or trigger pull was refused because the shot is blocked. */
  refused?(): void;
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
  /** Yaw aimed this turn (undefined until the player turns). */
  readonly yaw: number | undefined;
  /** Whether the player is aiming: the mouse moves the aim and a click fires. */
  readonly aiming: boolean;
  /** Charge level while holding fire, else null. */
  readonly power: number | null;
}

interface State {
  held: Set<Action>;
  angle: number;
  level: number;
  power: number | null;
  /** Absolute yaw aimed this turn; null keeps the snail's own. */
  yaw: number | null;
  aiming: boolean;
  /** An aim change not yet sent. */
  dirty: boolean;
  lastMove: string;
  lastSteer: number;
  active: boolean;
  guided: boolean;
}

/** Steering input of a guided shot from the held turn keys. */
const turnInput = (s: State): number => held(s, 'turnLeft', 'turnRight');

/** Sends a walk or steer intent when the held input changed. Aiming never moves the snail. */
function syncMove(s: State, deps: TurnDeps): void {
  if (s.guided) {
    const turn = turnInput(s);
    if (turn !== s.lastSteer) deps.send({ type: 'steer', input: -turn });
    s.lastSteer = turn;
    return;
  }
  const fwd = s.held.has('forward') ? 'right' : s.held.has('back') ? 'left' : 'stop';
  if (!s.active || fwd === s.lastMove) return;
  s.lastMove = fwd;
  deps.send({ type: 'move', direction: fwd, turn: 0 });
}

/** The current aim as an intent. */
const aimIntent = (s: State): ClientMessage => ({
  type: 'aim',
  angle: s.angle,
  power: s.level,
  ...(s.yaw === null ? {} : { facing: s.yaw }),
});

function makeCharge(s: State, deps: TurnDeps): FireCharge {
  return createFireCharge({
    now: deps.now,
    send: deps.send,
    needsCharge: () => needsCharge(deps.weapon()),
    angle: () => s.angle,
    onCharge: (_a, power) => {
      s.power = power;
    },
    onEnd: (sent) => {
      if (sent && s.power !== null) deps.fired?.(s.power);
      s.power = null;
    },
    every: deps.every,
  });
}

/** Nothing held, aiming 45 degrees up, not this player's turn. */
function freshState(): State {
  return {
    held: new Set(),
    angle: START_ANGLE,
    level: DEFAULT_POWER,
    power: null,
    yaw: null,
    aiming: false,
    dirty: false,
    lastMove: 'stop',
    lastSteer: 0,
    active: false,
    guided: false,
  };
}

/** Changes of elevation, yaw and set power; `tick` relays them so the TV arc follows. */
function aimers(
  s: State,
  deps: TurnDeps,
): { aim(next: number): void; turn(delta: number): void; adjust(delta: number): void } {
  return {
    aim: (next) => {
      const angle = Math.max(-MAX_ANGLE, Math.min(MAX_ANGLE, next));
      if (!s.active || angle === s.angle) return;
      s.angle = angle;
      s.dirty = true;
    },
    turn: (delta) => {
      if (!s.active || s.guided || delta === 0) return;
      const from = s.yaw ?? deps.facing?.() ?? 0;
      s.yaw = Math.atan2(Math.sin(from + delta), Math.cos(from + delta));
      s.dirty = true;
    },
    adjust: (delta) => {
      const level = Math.max(0.05, Math.min(1, s.level + delta));
      if (!s.active || level === s.level) return;
      s.level = level;
      s.dirty = true;
    },
  };
}

/** Sends the aim if it changed since the last time. */
function flush(s: State, deps: TurnDeps, charging: boolean): void {
  if (!s.dirty || charging) return;
  s.dirty = false;
  deps.send(aimIntent(s));
}

/** Fires at once with the set power (utilities and melee take none). */
function shoot(s: State, deps: TurnDeps): void {
  if (s.dirty || needsCharge(deps.weapon())) deps.send(aimIntent(s));
  s.dirty = false;
  if (deps.blocked?.()) return deps.refused?.();
  deps.send({ type: 'fire' });
  deps.fired?.(s.level);
}

/** Held stick, key and trigger input, applied once per tick. */
function held(s: State, plus: Action, minus: Action): number {
  return (s.held.has(plus) ? 1 : 0) - (s.held.has(minus) ? 1 : 0);
}

/** What pressing a button does on top of being held. */
function act(s: State, deps: TurnDeps, charge: FireCharge, a: Action): void {
  if (a === 'fire') {
    flush(s, deps, false);
    if (deps.blocked?.()) deps.refused?.();
    else charge.press();
  }
  if (a === 'cancel') charge.cancel();
  if (a === 'aimMode') s.aiming = !s.aiming;
  // The first click only takes aim, so a stray one never fires.
  if (a === 'shoot' && !charge.charging) {
    if (s.aiming) shoot(s, deps);
    else s.aiming = true;
  }
  if (a === 'jump' || a === 'backflip') deps.send({ type: a });
  if (a === 'endTurn') deps.send({ type: 'endTurn' });
}

/** Applies held input for `dt` seconds and relays what changed. */
function advance(
  s: State,
  deps: TurnDeps,
  charging: boolean,
  to: ReturnType<typeof aimers>,
  dt: number,
): void {
  const dir = held(s, 'aimUp', 'aimDown');
  if (dir !== 0) to.aim(s.angle + dir * AIM_RATE * dt);
  const push = held(s, 'powerUp', 'powerDown');
  if (push !== 0) to.adjust(push * POWER_RATE * dt);
  to.turn(turnInput(s) * YAW_RATE * dt);
  flush(s, deps, charging);
  syncMove(s, deps);
}

/**
 * Creates the controls of the local player.
 * @param deps sender, clock and selected weapon
 */
export function createTurnControls(deps: TurnDeps): TurnControls {
  const s = freshState();
  const charge = makeCharge(s, deps);
  const { aim, turn, adjust } = aimers(s, deps);
  return {
    adjust,
    press(a) {
      s.held.add(a);
      if (!s.active) return;
      act(s, deps, charge, a);
      syncMove(s, deps);
    },
    release(a) {
      s.held.delete(a);
      if (a === 'fire') charge.release();
      syncMove(s, deps);
    },
    drag(dx, dy) {
      if (!s.active || !s.aiming) return;
      turn(-dx * DRAG_YAW);
      aim(s.angle - dy * DRAG_AIM);
    },
    tick: (dt) => advance(s, deps, charge.charging, { aim, turn, adjust }, dt),
    announce() {
      if (s.active) deps.send(aimIntent(s));
    },
    setActive(active, guided = false) {
      if (!active) charge.cancel();
      if (active && !s.active) {
        s.lastMove = 'stop';
        s.yaw = null;
        s.angle = START_ANGLE;
      }
      s.active = active;
      if (!active) s.aiming = false;
      s.guided = guided;
      if (!guided) s.lastSteer = 0;
    },
    get angle() {
      return s.angle;
    },
    get yaw() {
      return s.yaw ?? undefined;
    },
    get aiming() {
      return s.aiming;
    },
    get level() {
      return s.level;
    },
    get power() {
      return s.power;
    },
  };
}
