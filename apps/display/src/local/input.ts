import { KEY_BINDINGS, PAD_BUTTONS, stickActions, type Action } from './bindings';

/** Where device input goes. */
export interface InputSink {
  press(a: Action): void;
  release(a: Action): void;
  /** Mouse movement in CSS px (aim). */
  drag(dx: number, dy: number): void;
  /** Changes the set power by a fraction. */
  power(delta: number): void;
  /** A gamepad or key was used (hides the mouse hints, not required). */
  activity?(): void;
}

/** Pointer travel (px) beyond which a press is a camera drag, not a click. */
export const CLICK_SLOP = 8;
/** Power change per wheel notch. */
export const WHEEL_POWER = 0.04;

/**
 * Mouse: right click toggles aim, moving then aims, wheel sets power, left click fires.
 * Dragging is the camera's.
 */
function bindMouse(el: HTMLElement, sink: InputSink): () => void {
  let last: { x: number; y: number } | null = null;
  let press: { x: number; y: number } | null = null;
  const move = (e: PointerEvent): void => {
    if (last && e.buttons === 0) sink.drag(e.clientX - last.x, e.clientY - last.y);
    last = { x: e.clientX, y: e.clientY };
  };
  const leave = (): void => void (last = null);
  const down = (e: PointerEvent): void => {
    press = e.button === 0 || e.button === 2 ? { x: e.clientX, y: e.clientY } : null;
  };
  const up = (e: PointerEvent): void => {
    if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) <= CLICK_SLOP) {
      const a: Action = e.button === 2 ? 'aimMode' : 'shoot';
      sink.press(a);
      sink.release(a);
    }
    press = null;
  };
  const wheel = (e: WheelEvent): void => {
    e.preventDefault();
    sink.power(e.deltaY > 0 ? -WHEEL_POWER : WHEEL_POWER);
  };
  const noMenu = (e: Event): void => e.preventDefault();
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerleave', leave);
  el.addEventListener('pointerdown', down);
  el.addEventListener('pointerup', up);
  el.addEventListener('wheel', wheel, { passive: false });
  el.addEventListener('contextmenu', noMenu);
  return () => {
    el.removeEventListener('pointermove', move);
    el.removeEventListener('pointerleave', leave);
    el.removeEventListener('pointerdown', down);
    el.removeEventListener('pointerup', up);
    el.removeEventListener('wheel', wheel);
    el.removeEventListener('contextmenu', noMenu);
  };
}

function bindKeys(sink: InputSink): () => void {
  const held = new Set<Action>();
  const down = (e: KeyboardEvent): void => {
    const a = KEY_BINDINGS[e.code];
    // The host's settings menu has the keyboard while it is open.
    if (!a || document.querySelector('.pause:not([hidden])')) return;
    // Let buttons keep their own Enter/Space activation.
    const activates = e.code === 'Enter' || e.code === 'Space';
    if (activates && (e.target as HTMLElement).closest?.('button')) return;
    e.preventDefault();
    if (e.repeat) return;
    held.add(a);
    sink.press(a);
  };
  const up = (e: KeyboardEvent): void => {
    const a = KEY_BINDINGS[e.code];
    if (!a || !held.delete(a)) return;
    sink.release(a);
  };
  const blur = (): void => {
    for (const a of held) sink.release(a);
    held.clear();
  };
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  window.addEventListener('blur', blur);
  return () => {
    window.removeEventListener('keydown', down);
    window.removeEventListener('keyup', up);
    window.removeEventListener('blur', blur);
  };
}

/** Polls every connected gamepad each frame and turns changes into press/release. */
export function bindPads(sink: InputSink): () => void {
  // Whatever is already down when binding belongs to the screen before this one.
  let held: Set<Action> | null = null;
  let frame = 0;
  const poll = (): void => {
    const now = new Set<Action>();
    for (const pad of navigator.getGamepads?.() ?? []) {
      if (!pad) continue;
      pad.buttons.forEach((b, i) => {
        const a = PAD_BUTTONS[i];
        if (a && b.pressed) now.add(a);
      });
      for (const a of stickActions(pad.axes)) now.add(a);
    }
    if (held) {
      for (const a of now) if (!held.has(a)) sink.press(a);
      for (const a of held) if (!now.has(a)) sink.release(a);
    }
    held = now;
    frame = requestAnimationFrame(poll);
  };
  frame = requestAnimationFrame(poll);
  return () => cancelAnimationFrame(frame);
}

/**
 * Binds keyboard, mouse (on `surface`) and gamepads; returns a disposer.
 * @param surface element the mouse acts on (the 3D canvas)
 * @param sink receives the actions
 */
export function bindInput(surface: HTMLElement, sink: InputSink): () => void {
  const offs = [bindKeys(sink), bindMouse(surface, sink), bindPads(sink)];
  return () => offs.forEach((off) => off());
}
