import { iconSvg } from '@snails/render';
import { ROUND_CLASS, SLOT_RIGHT } from './layers';

/**
 * Adds the gear button to `actions`; it opens and closes the settings drawer (`SLOT_RIGHT`).
 * A tap anywhere else closes it. Returns a disposer.
 */
export function mountSettingsMenu(actions: HTMLElement, doc: Document = document): () => void {
  const gear = doc.createElement('button');
  gear.type = 'button';
  gear.className = `${ROUND_CLASS} shell-gear`;
  gear.setAttribute('aria-label', 'Settings');
  gear.setAttribute('aria-expanded', 'false');
  gear.setAttribute('aria-controls', SLOT_RIGHT);
  gear.innerHTML = iconSvg('ui:settings');
  const drawer = (): HTMLElement | null => doc.getElementById(SLOT_RIGHT);
  const set = (open: boolean): void => {
    drawer()?.classList.toggle('open', open);
    gear.setAttribute('aria-expanded', String(open));
  };
  const outside = (e: Event): void => {
    const t = e.target as Node;
    if (!gear.contains(t) && !drawer()?.contains(t)) set(false);
  };
  gear.addEventListener('click', () => set(gear.getAttribute('aria-expanded') !== 'true'));
  doc.addEventListener('pointerdown', outside, true);
  actions.prepend(gear);
  return () => {
    doc.removeEventListener('pointerdown', outside, true);
    set(false);
    gear.remove();
  };
}
