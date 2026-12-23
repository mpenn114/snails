import { powerLabel } from '@snails/protocol';
import { iconSvg } from '@snails/render';
import { NUDGE_STEP, turnAim, type AimDirection } from './aim-math';
import { tryCapture } from '../platform/pointer';

/** A chevron drawn inline (no font glyph to go missing), turned clockwise from "up". */
const arrow = (deg: number): string =>
  `<svg viewBox="0 0 24 24" aria-hidden="true" style="transform:rotate(${deg}deg)"><path d="M4 16l8-9 8 9" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

/** Markup of the aiming extras: power slider, nudge arrows and the next-target button. */
export const AIM_PANEL_HTML = `
  <div class="ctl-power" role="slider" tabindex="0" aria-label="Shot power" aria-orientation="vertical"
    aria-valuemin="0" aria-valuemax="100"><div class="ctl-power-track"><div class="ctl-power-fill"></div><div class="ctl-power-last" hidden></div>
    <div class="ctl-power-knob"></div></div><output class="ctl-power-pct"></output></div>
  <div class="ctl-nudge">
    <button type="button" data-n="up" aria-label="Aim a touch higher">${arrow(0)}</button>
    <button type="button" data-n="left" aria-label="Aim a touch left">${arrow(270)}</button>
    <button type="button" data-n="right" aria-label="Aim a touch right">${arrow(90)}</button>
    <button type="button" data-n="down" aria-label="Aim a touch lower">${arrow(180)}</button>
  </div>
  <div class="ctl-cross" aria-hidden="true"></div>
  <div class="ctl-blocked" role="status">${iconSvg('ui:close')}<b>Blocked</b><span>Too close: aim higher or move</span></div>
  <button type="button" class="ctl-next">${iconSvg('ui:aim')}<span>Next target</span></button>`;

/** What the panel reads and writes. */
export interface AimPanelDeps {
  power(): number;
  /** Power of this snail's last shot, if it has made one. */
  lastPower(): number | null;
  setPower(power: number): void;
  direction(): AimDirection | null;
  setDirection(next: AimDirection): void;
  nextTarget(): void;
}

const NUDGES: Record<string, readonly [number, number]> = {
  up: [0, NUDGE_STEP],
  down: [0, -NUDGE_STEP],
  left: [-NUDGE_STEP, 0],
  right: [NUDGE_STEP, 0],
};
/** Hold a nudge arrow: first repeat after this long, then this often (ms). */
const HOLD_DELAY = 350;
const HOLD_EVERY = 70;

function bindSlider(slider: HTMLElement, deps: AimPanelDeps): () => void {
  const track = slider.querySelector<HTMLElement>('.ctl-power-track') as HTMLElement;
  let pointer: number | null = null;
  const at = (y: number): void => {
    const r = track.getBoundingClientRect();
    const p = Math.min(1, Math.max(0, (r.bottom - y) / Math.max(1, r.height)));
    deps.setPower(Math.round(p * 100) / 100);
  };
  const down = (e: PointerEvent): void => {
    e.preventDefault();
    pointer = e.pointerId;
    tryCapture(slider, e.pointerId);
    at(e.clientY);
  };
  const move = (e: PointerEvent): void => {
    if (e.pointerId === pointer) at(e.clientY);
  };
  const up = (): void => {
    pointer = null;
  };
  const key = (e: KeyboardEvent): void => {
    const step = e.key === 'ArrowUp' ? 0.02 : e.key === 'ArrowDown' ? -0.02 : 0;
    if (step === 0) return;
    e.preventDefault();
    deps.setPower(Math.min(1, Math.max(0, Math.round((deps.power() + step) * 100) / 100)));
  };
  slider.addEventListener('pointerdown', down);
  slider.addEventListener('pointermove', move);
  slider.addEventListener('pointerup', up);
  slider.addEventListener('pointercancel', up);
  slider.addEventListener('keydown', key);
  return () => {
    slider.removeEventListener('pointerdown', down);
    slider.removeEventListener('pointermove', move);
    slider.removeEventListener('pointerup', up);
    slider.removeEventListener('pointercancel', up);
    slider.removeEventListener('keydown', key);
  };
}

function bindNudges(box: HTMLElement, deps: AimPanelDeps): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const stop = (): void => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };
  const nudge = (name: string): void => {
    const from = deps.direction();
    const step = NUDGES[name];
    if (from && step) deps.setDirection(turnAim(from, step[0], step[1]));
  };
  const repeat = (name: string, ms: number): void => {
    timer = setTimeout(() => {
      nudge(name);
      repeat(name, HOLD_EVERY);
    }, ms);
  };
  const down = (e: PointerEvent): void => {
    const b = (e.target as HTMLElement).closest?.<HTMLElement>('[data-n]');
    if (!b) return;
    e.preventDefault();
    stop();
    nudge(b.dataset.n as string);
    repeat(b.dataset.n as string, HOLD_DELAY);
  };
  // Keyboard activation arrives as a click with no pointer (detail 0).
  const click = (e: MouseEvent): void => {
    const b = (e.target as HTMLElement).closest?.<HTMLElement>('[data-n]');
    if (b && e.detail === 0) nudge(b.dataset.n as string);
  };
  box.addEventListener('pointerdown', down);
  box.addEventListener('click', click);
  for (const n of ['pointerup', 'pointercancel', 'pointerleave']) box.addEventListener(n, stop);
  return () => {
    stop();
    box.removeEventListener('pointerdown', down);
    box.removeEventListener('click', click);
    for (const n of ['pointerup', 'pointercancel', 'pointerleave']) {
      box.removeEventListener(n, stop);
    }
  };
}

/** Wires the panel inside `root`; `paint` shows the current power. */
export function wireAimPanel(
  root: HTMLElement,
  deps: AimPanelDeps,
): { paint(): void; dispose(): void } {
  const q = (s: string): HTMLElement => root.querySelector<HTMLElement>(s) as HTMLElement;
  const slider = q('.ctl-power');
  const offs = [bindSlider(slider, deps), bindNudges(q('.ctl-nudge'), deps)];
  const next = q('.ctl-next');
  const onNext = (): void => deps.nextTarget();
  next.addEventListener('click', onNext);
  return {
    paint() {
      const p = deps.power();
      slider.style.setProperty('--p', `${Math.round(p * 100)}%`);
      slider.setAttribute('aria-valuenow', String(Math.round(p * 100)));
      q('.ctl-power-pct').textContent = powerLabel(p);
      const last = deps.lastPower();
      const tick = q('.ctl-power-last');
      tick.hidden = last === null;
      tick.style.bottom = `${Math.round((last ?? 0) * 100)}%`;
    },
    dispose() {
      offs.forEach((off) => off());
      next.removeEventListener('click', onNext);
    },
  };
}
