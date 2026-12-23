import type { BusName } from '@snails/render';
import { MENU_TIERS, type MenuTier } from './preferences';

/** What the menu reads and changes. */
export interface PauseControls {
  volume: () => number;
  setVolume: (v: number) => void;
  busLevel: (bus: BusName) => number;
  setBusLevel: (bus: BusName, v: number) => void;
  muted: () => boolean;
  setMuted: (m: boolean) => void;
  tier: () => MenuTier | 'auto';
  setTier: (t: MenuTier | 'auto') => void;
  reducedMotion: () => boolean;
  setReducedMotion: (r: boolean) => void;
  toggleFullscreen: () => void;
}

const seg = (name: string, options: readonly (readonly [string, string])[]): string =>
  `<div class="seg" data-seg="${name}">${options.map(([v, l]) => `<button type="button" data-v="${v}">${l}</button>`).join('')}</div>`;

const BUS_SLIDERS: readonly (readonly [BusName, string])[] = [
  ['music', 'Music'],
  ['sfx', 'Effects'],
  ['voice', 'Voices'],
  ['ambience', 'Ambience'],
];

const slider = (attr: string, label: string): string =>
  `<label>${label} <input type="range" min="0" max="100" step="5" ${attr}></label>`;

/** Menu markup. */
export function pauseHtml(): string {
  const tiers = (['auto', ...MENU_TIERS] as const).map((t) => [t, t.toUpperCase()] as const);
  const onOff = [
    ['0', 'OFF'],
    ['1', 'ON'],
  ] as const;
  return (
    `<div class="menu" role="dialog" aria-modal="true" aria-label="Menu"><h2>Menu</h2>` +
    `<p class="note">The match keeps running while this is open.</p>` +
    slider('data-volume', 'Volume') +
    BUS_SLIDERS.map(([bus, label]) => slider(`data-bus="${bus}"`, label)).join('') +
    `<div class="opt">Mute ${seg('mute', onOff)}</div>` +
    `<div class="opt">Quality ${seg('tier', tiers)}</div>` +
    `<p class="note">Press P for frame times.</p>` +
    `<div class="opt">Reduced motion ${seg('motion', onOff)}</div>` +
    `<button type="button" class="wide" data-full>Toggle fullscreen (F)</button>` +
    `<button type="button" class="wide primary" data-close>Back to the garden (Esc)</button></div>`
  );
}

function paint(el: HTMLElement, c: PauseControls): void {
  (el.querySelector('[data-volume]') as HTMLInputElement).value = String(
    Math.round(c.volume() * 100),
  );
  for (const i of el.querySelectorAll<HTMLInputElement>('[data-bus]')) {
    i.value = String(Math.round(c.busLevel(i.dataset.bus as BusName) * 100));
  }
  const current: Record<string, string> = {
    mute: c.muted() ? '1' : '0',
    tier: c.tier(),
    motion: c.reducedMotion() ? '1' : '0',
  };
  for (const b of el.querySelectorAll<HTMLElement>('[data-seg] button')) {
    const name = b.parentElement?.dataset.seg ?? '';
    b.setAttribute('aria-pressed', String(current[name] === b.dataset.v));
  }
}

function apply(seg: string, value: string, c: PauseControls): void {
  if (seg === 'mute') c.setMuted(value === '1');
  else if (seg === 'motion') c.setReducedMotion(value === '1');
  else c.setTier(value === 'auto' ? value : (MENU_TIERS.find((t) => t === value) ?? c.tier()));
}

/** Host menu overlay, toggled with Esc. */
export function mountPause(
  root: HTMLElement,
  controls: PauseControls,
): { toggle: (open?: boolean) => void; refresh: () => void } {
  const el = document.createElement('div');
  el.className = 'pause';
  el.hidden = true;
  el.innerHTML = pauseHtml();
  root.appendChild(el);
  const toggle = (open = el.hidden): void => {
    el.hidden = !open;
    if (!open) return;
    paint(el, controls);
    el.querySelector<HTMLElement>('[data-close]')?.focus();
  };
  el.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button');
    if (!b) return;
    if (b.hasAttribute('data-close')) return toggle(false);
    if (b.hasAttribute('data-full')) return controls.toggleFullscreen();
    apply(b.parentElement?.dataset.seg ?? '', b.dataset.v ?? '', controls);
    paint(el, controls);
  });
  el.querySelector('[data-volume]')?.addEventListener('input', (e) => {
    controls.setVolume(Number((e.target as HTMLInputElement).value) / 100);
  });
  for (const i of el.querySelectorAll<HTMLInputElement>('[data-bus]')) {
    i.addEventListener('input', () =>
      controls.setBusLevel(i.dataset.bus as BusName, Number(i.value) / 100),
    );
  }
  return { toggle, refresh: () => !el.hidden && paint(el, controls) };
}
