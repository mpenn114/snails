import type { ControllerClient } from '../net/client';
import { tryCapture } from '../platform/pointer';
import { START_ANGLE, START_POWER } from './aim-memory';
import type { AimStore } from './aim-store';
import { createFireCharge, powerLabel } from '@snails/protocol';
import type { FireCharge } from '@snails/protocol';

/** Aim elevation used before anything is known (core's default aim). */
const FALLBACK_ANGLE = START_ANGLE;
const FALLBACK_POWER = START_POWER;

/** Last aim of the active snail as the server reported it (wire: mrad, permille). */
export function trackServerAim(client: ControllerClient): {
  angle: () => number | null;
  power: () => number | null;
  facing: () => number | null;
  dispose: () => void;
} {
  let angle: number | null = null;
  let power: number | null = null;
  let facing: number | null = null;
  const off = client.on('snapshot', (s) => {
    const sn = s.snails.find((n) => n[0] === s.turn[1]);
    const a = sn?.[10];
    const p = sn?.[11];
    // A snail that has never aimed is sent as zero power: that is no aim at all.
    angle = typeof a === 'number' && p !== 0 ? a / 1000 : null;
    const f = sn?.[7];
    facing = typeof f === 'number' ? f / 1000 : null;
    power = typeof p === 'number' && p !== 0 ? p / 1000 : null;
  });
  return { angle: () => angle, power: () => power, facing: () => facing, dispose: off };
}

/** Where the drag aim and the Fire button get their current angle and power from. */
export interface AimSource {
  angle(): number;
  power(): number;
  /** Yaw of the snail: as aimed locally, else as the server has it. */
  facing(): number;
}

/** Current aim: the local drag/charge first, then the server's, then core's default. */
export function aimSource(
  store: AimStore | undefined,
  server: ReturnType<typeof trackServerAim>,
): AimSource {
  return {
    angle: () => store?.state.aim?.angle ?? server.angle() ?? FALLBACK_ANGLE,
    power: () => store?.state.aim?.power ?? server.power() ?? FALLBACK_POWER,
    facing: () => store?.state.aim?.facing ?? server.facing() ?? 0,
  };
}

/** Shakes the button to say no; always true, so the press goes no further. */
function refuse(button: HTMLElement): boolean {
  button.classList.remove('refused');
  void button.offsetWidth; // restarts the shake
  button.classList.add('refused');
  navigator.vibrate?.([30, 40, 30]);
  return true;
}

/** DOM events (pointer, keyboard, focus loss) of the Fire button feeding the charge controller. */
function bindFireEvents(
  button: HTMLElement,
  charge: FireCharge,
  lineUp: () => boolean,
): { cancel(): void; dispose(): void } {
  let pointer: number | null = null;
  const down = (e: PointerEvent): void => {
    if (pointer !== null) return;
    e.preventDefault();
    if (lineUp()) return;
    pointer = e.pointerId;
    tryCapture(button, e.pointerId);
    charge.press();
  };
  const up = (e: PointerEvent): void => {
    if (e.pointerId !== pointer) return;
    pointer = null;
    if (e.type === 'pointercancel') charge.cancel();
    else charge.release();
  };
  const keyDown = (e: KeyboardEvent): void => {
    if (e.key !== ' ' && e.key !== 'Enter') return;
    e.preventDefault();
    if (!e.repeat && !lineUp()) charge.press();
  };
  const keyUp = (e: KeyboardEvent): void => {
    if (e.key !== ' ' && e.key !== 'Enter') return;
    e.preventDefault();
    charge.release();
  };
  const cancel = (): void => {
    pointer = null;
    charge.cancel();
  };
  const noMenu = (e: Event): void => e.preventDefault();
  button.addEventListener('pointerdown', down);
  button.addEventListener('pointerup', up);
  button.addEventListener('pointercancel', up);
  button.addEventListener('keydown', keyDown);
  button.addEventListener('keyup', keyUp);
  button.addEventListener('contextmenu', noMenu);
  button.addEventListener('blur', cancel);
  window.addEventListener('blur', cancel);
  return {
    cancel,
    dispose() {
      cancel();
      button.removeEventListener('pointerdown', down);
      button.removeEventListener('pointerup', up);
      button.removeEventListener('pointercancel', up);
      button.removeEventListener('keydown', keyDown);
      button.removeEventListener('keyup', keyUp);
      button.removeEventListener('contextmenu', noMenu);
      button.removeEventListener('blur', cancel);
      window.removeEventListener('blur', cancel);
    },
  };
}

/** Options of {@link wireFireButton}. */
export interface FireButtonOptions {
  button: HTMLElement;
  /** The big power gauge (a `.ctl-gauge` with a fill and a label child). */
  gauge: HTMLElement;
  client: ControllerClient;
  aim: AimSource;
  store?: AimStore | undefined;
  /** Whether the selected weapon takes power. */
  needsCharge(): boolean;
  /** Hold-to-charge instead of a set power (the "Classic charge" option). */
  classic(): boolean;
}

/**
 * Wires Fire. With a set power (the default) a tap shoots exactly the shot shown; with classic
 * charge, holding fills the power gauge and releasing shoots. Keyboard: Space or Enter.
 */
export function wireFireButton(o: FireButtonOptions): { cancel(): void; dispose(): void } {
  const fill = o.gauge.querySelector<HTMLElement>('.ctl-gauge-fill');
  const label = o.gauge.querySelector<HTMLElement>('.ctl-gauge-pct');
  const show = (power: number | null): void => {
    o.gauge.classList.toggle('on', power !== null);
    o.button.classList.toggle('charging', power !== null);
    if (power === null) return;
    fill?.style.setProperty('--p', `${Math.round(power * 100)}%`);
    if (label) label.textContent = powerLabel(power);
  };
  const charging = (): boolean => o.classic() && o.needsCharge();
  const charge = createFireCharge({
    now: () => performance.now(),
    send: (m) => {
      // A tap shoots what the arc shows: say so exactly, just before firing.
      if (m.type === 'fire' && !o.classic() && o.needsCharge()) {
        o.client.send({
          type: 'aim',
          angle: o.aim.angle(),
          power: o.aim.power(),
          facing: o.aim.facing(),
        });
      }
      o.client.send(m);
    },
    needsCharge: charging,
    angle: o.aim.angle,
    facing: () => o.store?.state.aim?.facing,
    onCharge: (angle, power) => {
      o.store?.setAimMode(true);
      o.store?.setAim(angle, power);
      show(power);
    },
    onEnd: (fired) => {
      show(null);
      if (!fired) o.gauge.classList.add('hint');
      if (!fired) setTimeout(() => o.gauge.classList.remove('hint'), 1500);
    },
    every: (fn, ms) => {
      const h = setInterval(fn, ms);
      return () => clearInterval(h);
    },
  });
  // Never shoot blind: with a set power the first tap only brings up the aim. A shot that rock
  // blocks at point blank shakes the button instead.
  const lineUp = (): boolean => {
    const s = o.store?.state;
    if (o.classic() || !s) return false;
    if (s.aimMode && s.blocked) return refuse(o.button);
    if (!o.needsCharge() || s.aimMode) return false;
    o.store?.setAimMode(true);
    return o.store?.state.aimMode === true;
  };
  const events = bindFireEvents(o.button, charge, lineUp);
  return {
    cancel: events.cancel,
    dispose() {
      events.dispose();
    },
  };
}
