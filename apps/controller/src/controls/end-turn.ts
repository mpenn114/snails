import { iconSvg } from '@snails/render';
import type { ControllerClient } from '../net/client';

/** How long the button stays armed waiting for the confirming second tap. */
const CONFIRM_MS = 3000;

/**
 * The End turn pill: two taps (arm, then confirm) send `endTurn`, so a stray thumb never costs a
 * turn. Appended to the own-turn layer. Returns `reset` (disarm) and `dispose`.
 */
export function createEndTurn(
  parent: HTMLElement,
  client: Pick<ControllerClient, 'send'>,
): { reset(): void; dispose(): void } {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'ctl-end';
  let timer: ReturnType<typeof setTimeout> | undefined;
  const paint = (armed: boolean): void => {
    b.classList.toggle('arm', armed);
    b.innerHTML = `${iconSvg('ui:end-turn')}<span>${armed ? 'Tap to confirm' : 'End turn'}</span>`;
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
    client.send({ type: 'endTurn' });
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
