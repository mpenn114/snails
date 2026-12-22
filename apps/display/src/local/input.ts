import { KEY_BINDINGS, PAD_BUTTONS, stickActions, type Action } from './bindings';

/** Where device input goes. */
export interface InputSink {
  press(a: Action): void;
  release(a: Action): void;
  /** Mouse drag in CSS px (aim). */
  drag(dx: number, dy: number): void;
  /** A gamepad or key was used (hides the mouse hints, not required). */
  activity?(): void;
}

/** Pointer travel (px) that turns a press into an aim drag. */
export const DRAG_SLOP = 8;
/** Holding the left button still this long starts charging the shot. */
export const HOLD_MS = 180;

/** Mouse: press and hold to charge (drag while charging to aim), drag to aim, wheel for weapons. */
function bindMouse(el: HTMLElement, sink: InputSink): () => void {
  let start: { x: number; y: number; lastX: number; lastY: number; button: number } | null = null;
  let timer: number | null = null;
  let charging = false;
  let dragging = false;
  const clear = (): void => {
    if (timer !== null) window.clearTimeout(timer);
    timer = null;
  };
  const down = (e: PointerEvent): void => {
    if (e.button === 2 && charging) {
      charging = false;
      return sink.press('cancel');
    }
    start = { x: e.clientX, y: e.clientY, lastX: e.clientX, lastY: e.clientY, button: e.button };
    dragging = e.button !== 0;
    if (e.button === 0)
      timer = window.setTimeout(() => {
        charging = true;
        sink.press('fire');
      }, HOLD_MS);
  };
  const move = (e: PointerEvent): void => {
    if (!start) return;
    if (!dragging && Math.hypot(e.clientX - start.x, e.clientY - start.y) > DRAG_SLOP) {
      dragging = true;
      if (!charging) clear();
    }
    if (dragging) sink.drag(e.clientX - start.lastX, e.clientY - start.lastY);
    start.lastX = e.clientX;
    start.lastY = e.clientY;
  };
  const up = (): void => {
    clear();
    if (charging) sink.release('fire');
    charging = false;
    start = null;
  };
  const wheel = (e: WheelEvent): void => {
    e.preventDefault();
    const a: Action = e.deltaY > 0 ? 'weaponNext' : 'weaponPrev';
    sink.press(a);
    sink.release(a);
  };
  const noMenu = (e: Event): void => e.preventDefault();
  el.addEventListener('pointerdown', down);
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
  el.addEventListener('wheel', wheel, { passive: false });
  el.addEventListener('contextmenu', noMenu);
  return () => {
    clear();
    el.removeEventListener('pointerdown', down);
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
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
