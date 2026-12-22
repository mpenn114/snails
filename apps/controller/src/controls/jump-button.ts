import { buzz } from '../feedback/haptics';

/** How long the Jump button is held before it becomes a backflip. */
export const FLIP_HOLD_MS = 350;
/** Thumb travel (px) from the press point that counts as a backflip swipe. */
export const FLIP_SWIPE_PX = 28;

/** What the jump button can do. */
export interface JumpActions {
  jump(): void;
  backflip(): void;
}

/**
 * The Jump button: a tap jumps, holding it or swiping off it backflips. Keyboard activation
 * (a click without a pointer) jumps. Returns a disposer.
 */
export function wireJumpButton(button: HTMLElement, actions: JumpActions): () => void {
  let press: { id: number; x: number; y: number } | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const end = (): void => {
    clearTimeout(timer);
    press = null;
    button.classList.remove('holding');
  };
  const flip = (): void => {
    end();
    buzz('flip');
    actions.backflip();
  };
  const down = (e: PointerEvent): void => {
    if (press) return;
    press = { id: e.pointerId, x: e.clientX, y: e.clientY };
    button.setPointerCapture?.(e.pointerId);
    button.classList.add('holding');
    timer = setTimeout(flip, FLIP_HOLD_MS);
  };
  const move = (e: PointerEvent): void => {
    if (e.pointerId !== press?.id) return;
    if (Math.hypot(e.clientX - press.x, e.clientY - press.y) >= FLIP_SWIPE_PX) flip();
  };
  const up = (e: PointerEvent): void => {
    if (e.pointerId !== press?.id) return;
    end();
    actions.jump();
  };
  const click = (e: MouseEvent): void => {
    if (e.detail === 0) actions.jump();
  };
  const noMenu = (e: Event): void => e.preventDefault();
  const events = [
    ['pointerdown', down],
    ['pointermove', move],
    ['pointerup', up],
    ['pointercancel', end],
    ['click', click],
    ['contextmenu', noMenu],
  ] as [string, EventListener][];
  events.forEach(([type, fn]) => button.addEventListener(type, fn));
  return () => {
    end();
    events.forEach(([type, fn]) => button.removeEventListener(type, fn));
  };
}
