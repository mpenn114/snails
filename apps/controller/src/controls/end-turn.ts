import { iconSvg } from '@snails/render';
import type { ControllerClient } from '../net/client';

/** How long a pill stays armed waiting for the confirming second tap. */
const CONFIRM_MS = 3000;

/** A turn-ending pill that takes two taps. */
export interface ConfirmPill {
  reset(): void;
  dispose(): void;
}

/** Appends a two-tap (arm, then confirm) pill, so a stray thumb never costs a turn. */
function createPill(
  parent: HTMLElement,
  spec: { className: string; icon: string; label: string; confirm(): void },
): ConfirmPill {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = spec.className;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const paint = (armed: boolean): void => {
    b.classList.toggle('arm', armed);
    b.innerHTML = `${iconSvg(spec.icon)}<span>${armed ? 'Tap to confirm' : spec.label}</span>`;
  };
  const reset = (): void => {
    clearTimeout(timer);
    paint(false);
  };
  b.addEventListener('click', () => {
    if (!b.classList.contains('arm')) {
      paint(true);
      timer = setTimeout(reset, CONFIRM_MS);
      return;
    }
    reset();
    spec.confirm();
  });
  reset();
  parent.append(b);
  return {
    reset,
    dispose() {
      clearTimeout(timer);
      b.remove();
    },
  };
}

/** The End turn and Hide pills of the action phase, in one row. */
export function createEndTurn(
  parent: HTMLElement,
  client: Pick<ControllerClient, 'send'>,
): ConfirmPill {
  const row = document.createElement('div');
  row.className = 'ctl-pills';
  parent.append(row);
  const pills = [
    createPill(row, {
      className: 'ctl-hide',
      icon: 'ui:retreat',
      label: 'Hide',
      confirm: () => client.send({ type: 'shellRetreat' }),
    }),
    createPill(row, {
      className: 'ctl-end',
      icon: 'ui:end-turn',
      label: 'End turn',
      confirm: () => client.send({ type: 'endTurn' }),
    }),
  ];
  return {
    reset: () => pills.forEach((p) => p.reset()),
    dispose() {
      pills.forEach((p) => p.dispose());
      row.remove();
    },
  };
}
