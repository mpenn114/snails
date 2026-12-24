import type { ControllerClient } from '../net/client';
import { DEFAULT_SCREEN_FACING, stickToMove } from './aim-mapping';
import type { ScreenFacing } from './aim-mapping';
import { clampKnob, onChange } from './joystick';
import type { MoveDirection } from './joystick';
import { createThrottle } from './throttle';
import { stickToSteer } from './steering';
import { stickSpeed } from './stick-speed';
import { tryCapture } from '../platform/pointer';

/** Joystick travel radius (px) and deadzone along the snail's screen facing. */
const STICK_RADIUS = 60;
const STICK_DEADZONE = 10;
/** A held stick is re-read this often: the snail and camera turn under a still thumb. */
const HOLD_INTERVAL_MS = 100;
/** Steering sends at ~20 Hz. */
const AIM_INTERVAL_MS = 50;

/** Handle to a set of gestures. */
export interface Gestures {
  /** Releases everything held (sends move stop, hides aim visual). */
  release(): void;
  dispose(): void;
}

/** Drives a pointer-captured gesture: `move` gets offsets from the pointer-down origin. */
function trackPointer(
  el: HTMLElement,
  handlers: {
    down?: (x: number, y: number) => void;
    move: (dx: number, dy: number) => void;
    up: () => void;
  },
): () => void {
  let id: number | null = null;
  let ox = 0;
  let oy = 0;
  let onWindow = false;
  const onMove = (e: PointerEvent): void => {
    if (e.pointerId === id) handlers.move(e.clientX - ox, e.clientY - oy);
  };
  const onEnd = (e: PointerEvent): void => {
    if (e.pointerId !== id) return;
    id = null;
    if (onWindow) setWindow(false);
    handlers.up();
  };
  const setWindow = (on: boolean): void => {
    onWindow = on;
    const m = on ? 'addEventListener' : 'removeEventListener';
    window[m]('pointermove', onMove as EventListener);
    window[m]('pointerup', onEnd as EventListener);
    window[m]('pointercancel', onEnd as EventListener);
  };
  const onDown = (e: PointerEvent): void => {
    if (id !== null) return;
    id = e.pointerId;
    ox = e.clientX;
    oy = e.clientY;
    if (!tryCapture(el, id)) setWindow(true);
    handlers.down?.(ox, oy);
    handlers.move(0, 0);
  };
  el.addEventListener('pointerdown', onDown);
  el.addEventListener('pointermove', onMove);
  el.addEventListener('pointerup', onEnd);
  el.addEventListener('pointercancel', onEnd);
  el.addEventListener('lostpointercapture', onEnd);
  return () => {
    el.removeEventListener('pointerdown', onDown);
    el.removeEventListener('pointermove', onMove);
    el.removeEventListener('pointerup', onEnd);
    el.removeEventListener('pointercancel', onEnd);
    el.removeEventListener('lostpointercapture', onEnd);
    if (onWindow) setWindow(false);
    if (id !== null) handlers.up();
  };
}

function steerThrottle(client: ControllerClient): ReturnType<typeof createThrottle<number>> {
  return createThrottle<number>((input) => client.send({ type: 'steer', input }), AIM_INTERVAL_MS, {
    now: () => performance.now(),
    setTimeout: (fn, ms) => setTimeout(fn, ms),
    clearTimeout: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
  });
}

/** Re-reads a held stick offset until released. */
function holdRepeater(apply: (dx: number, dy: number) => void) {
  let at: [number, number] = [0, 0];
  let timer: ReturnType<typeof setInterval> | null = null;
  return {
    set(dx: number, dy: number): void {
      at = [dx, dy];
      timer ??= setInterval(() => apply(...at), HOLD_INTERVAL_MS);
      apply(dx, dy);
    },
    stop(): void {
      if (timer !== null) clearInterval(timer);
      timer = null;
    },
  };
}

/** Sends `move` (with `turn` and a crawl speed) only when `direction|turn|speed` changes. */
function moveSender(client: ControllerClient): (key: string) => void {
  return onChange<string>((key) => {
    const [d, t, s] = key.split('|') as [MoveDirection, string, string];
    const turnField = Number(t) === 0 ? {} : { turn: Number(t) };
    const speed = d === 'stop' || Number(s) >= 1 ? {} : { magnitude: Number(s) };
    client.send({ type: 'move', direction: d, ...turnField, ...speed });
  }, 'stop|0|1');
}

/**
 * Wires the joystick element to `move` intents (sent only on change). While `steering()` is true
 * (a guided missile of mine is in flight) its horizontal deflection becomes throttled `steer`
 * intents instead (and no `move`).
 */
export function bindJoystick(
  stick: HTMLElement,
  knob: HTMLElement,
  client: ControllerClient,
  facing: () => ScreenFacing = () => DEFAULT_SCREEN_FACING,
  steering: () => boolean = () => false,
): Gestures {
  let dir: MoveDirection = 'stop';
  let turn = 0;
  let speed = 1;
  let steered = false;
  const steer = steerThrottle(client);
  const stopSteer = (): void => {
    steer.cancel();
    if (steered) client.send({ type: 'steer', input: 0 });
    steered = false;
  };
  const send = moveSender(client);
  const sendMove = (): void => send(`${dir}|${turn}|${speed}`);
  const drop = (): void => {
    hold.stop();
    knob.style.transform = '';
    stopSteer();
    dir = 'stop';
    turn = 0;
    speed = 1;
    sendMove();
  };
  const apply = (dx: number, dy: number): void => {
    if (steering()) {
      steered = true;
      steer.push(stickToSteer(dx, STICK_RADIUS));
      return;
    }
    const m = stickToMove(dx, dy, facing(), STICK_DEADZONE, dir);
    dir = m.direction;
    turn = m.turn;
    speed = stickSpeed(Math.hypot(dx, dy), STICK_RADIUS, STICK_DEADZONE);
    sendMove();
  };
  const hold = holdRepeater(apply);
  const off = trackPointer(stick, {
    move(dx, dy) {
      const k = clampKnob(dx, dy, STICK_RADIUS);
      knob.style.transform = `translate(${k.x}px,${k.y}px)`;
      hold.set(dx, dy);
    },
    up: drop,
  });
  return {
    release: drop,
    dispose() {
      off();
      hold.stop();
      steer.cancel();
    },
  };
}
