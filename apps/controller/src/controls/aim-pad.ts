import { dragAim, type AimDirection } from './aim-math';
import { tryCapture } from '../platform/pointer';

/** What the pad reads and writes. */
export interface AimPadDeps {
  /** Current direction, or null when the player may not aim. */
  read(): AimDirection | null;
  write(next: AimDirection): void;
  /** Pinch: above 1 asks to look closer. */
  zoom(factor: number): void;
  /** The first finger of a drag went down. */
  start(): void;
}

/** Finger travel (px) before a touch counts as a drag. */
const SLOP = 4;

interface Finger {
  x: number;
  y: number;
  t: number;
}

/**
 * Binds the free screen as an aiming surface: one finger turns the snail and raises the aim,
 * two fingers zoom. Returns release (lets go of every finger) and dispose.
 */
export function bindAimPad(
  el: HTMLElement,
  deps: AimPadDeps,
): { release(): void; dispose(): void } {
  const fingers = new Map<number, Finger>();
  let dragging = false;
  let pinched = false;
  const span = (): number => {
    const [a, b] = [...fingers.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  const down = (e: PointerEvent): void => {
    e.preventDefault();
    tryCapture(el, e.pointerId);
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, t: e.timeStamp });
    if (fingers.size > 1) pinched = true;
  };
  const move = (e: PointerEvent): void => {
    const f = fingers.get(e.pointerId);
    if (!f) return;
    const dx = e.clientX - f.x;
    const dy = e.clientY - f.y;
    if (fingers.size > 1) {
      const before = span();
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, t: e.timeStamp });
      if (before > 0) deps.zoom(span() / before);
      return;
    }
    // A pinch ending one finger at a time must not swing the aim.
    if (pinched || (!dragging && Math.hypot(dx, dy) < SLOP)) return;
    if (!dragging) deps.start();
    dragging = true;
    const from = deps.read();
    if (from) deps.write(dragAim(from, dx, dy, e.timeStamp - f.t, window.innerHeight));
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, t: e.timeStamp });
  };
  const up = (e: PointerEvent): void => {
    fingers.delete(e.pointerId);
    if (fingers.size === 0) dragging = pinched = false;
  };
  const release = (): void => {
    fingers.clear();
    dragging = pinched = false;
  };
  const events = [
    ['pointerdown', down],
    ['pointermove', move],
    ['pointerup', up],
    ['pointercancel', up],
    ['lostpointercapture', up],
  ] as const;
  for (const [name, fn] of events) el.addEventListener(name, fn as EventListener);
  return {
    release,
    dispose() {
      release();
      for (const [name, fn] of events) el.removeEventListener(name, fn as EventListener);
    },
  };
}
