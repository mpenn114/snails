import { HUD_BASE_CSS } from './styles-base';
import { HUD_EVENT_CSS, HUD_REPLAY_CSS } from './styles-events';
import { HUD_END_CSS } from './styles-end';

/** Adds the broadcast HUD stylesheet once. */
export function injectHudStyles(doc: Document): void {
  if (doc.getElementById('snails-hud')) return;
  const style = doc.createElement('style');
  style.id = 'snails-hud';
  style.textContent = HUD_BASE_CSS + HUD_EVENT_CSS + HUD_END_CSS + HUD_REPLAY_CSS;
  doc.head.append(style);
}
