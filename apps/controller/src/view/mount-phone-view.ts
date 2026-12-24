import { iconSvg } from '@snails/render';
import type { AimStore } from '../controls/aim-store';
import type { ControllerClient } from '../net/client';
import { attachPhoneView } from './phone-view-loader';
import type { PhoneViewHandle } from './phone-view-loader';
import { BTN_CLASS, SLOT_RIGHT } from '../shell/layers';
import { safeStorage } from '../platform/ios';
import { PHONE_QUALITIES, QUALITY_KEY } from './phone-quality';

/**
 * Adds the full-screen 3D view container behind the UI plus a small battery-saver toggle, and
 * attaches the lazily loaded PhoneView to the client. Returns a disposer carrying the PhoneViewHandle as `handle` (e.g. for `handle.setAiming`).
 */
export function mountPhoneView(
  client: ControllerClient,
  doc: Document = document,
  aimStore?: AimStore,
  playerId?: string,
): (() => void) & { handle: PhoneViewHandle } {
  const container = doc.createElement('div');
  container.id = 'phone-view';
  container.style.cssText = 'position:fixed;inset:0;z-index:0';
  doc.body.insertBefore(container, doc.body.firstChild);

  const toggle = doc.createElement('button');
  toggle.type = 'button';
  const paint = (on: boolean): void => {
    toggle.innerHTML = `${iconSvg('ui:battery')}<span>Battery saver: ${on ? 'on' : 'off'}</span>`;
    toggle.setAttribute('aria-pressed', String(on));
  };
  paint(false);
  toggle.className = `${BTN_CLASS} shell-battery`;
  let on = false;
  const handle: PhoneViewHandle = attachPhoneView(client, container, undefined, aimStore, playerId);
  toggle.addEventListener('click', () => {
    on = !on;
    paint(on);
    handle.setBatterySaver(on);
  });
  (doc.getElementById(SLOT_RIGHT) ?? doc.body).appendChild(toggle);

  const extras = addQualityToggles(handle, toggle);

  const dispose = (): void => {
    for (const b of extras) b.remove();
    handle.dispose();
    container.remove();
    toggle.remove();
  };
  return Object.assign(dispose, { handle });
}

/** The Quality and frame-time buttons, after the battery saver in the settings drawer. */
function addQualityToggles(handle: PhoneViewHandle, after: HTMLElement): HTMLButtonElement[] {
  const button = (): HTMLButtonElement => {
    const b = after.ownerDocument.createElement('button');
    b.type = 'button';
    b.className = BTN_CLASS;
    return b;
  };
  const storage = safeStorage();
  const quality = button();
  let chosen = PHONE_QUALITIES.find((q) => q === storage?.getItem(QUALITY_KEY)) ?? 'auto';
  quality.textContent = `Quality: ${chosen}`;
  quality.addEventListener('click', () => {
    const next = (PHONE_QUALITIES.indexOf(chosen) + 1) % PHONE_QUALITIES.length;
    chosen = PHONE_QUALITIES[next]!;
    quality.textContent = `Quality: ${chosen}`;
    storage?.setItem(QUALITY_KEY, chosen);
    handle.setQuality(chosen);
  });
  handle.setQuality(chosen);
  const times = button();
  times.classList.add('frame-times');
  let on = false;
  const paint = (): void => void (times.textContent = `Frame times: ${on ? 'on' : 'off'}`);
  paint();
  times.addEventListener('click', () => {
    on = !on;
    paint();
    handle.setOverlay(on);
  });
  after.after(quality, times);
  return [quality, times];
}
