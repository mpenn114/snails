import {
  audioContextFactory,
  createSynth,
  DEFAULT_LEVELS,
  loadAudioSettings,
  muteFromQuery,
  saveAudioSettings,
} from '@snails/render';
import type { AudioWindow, BusName, MatchRenderer, QualityTier, Synth } from '@snails/render';
import { mountPause, type PauseControls } from './pause';
import { loadPrefs, MENU_TIERS, safeStorage, savePrefs, type MenuTier } from './preferences';

/** The shared synth, honouring stored settings and `?mute=1`. Unlocks on the first gesture. */
export function createDisplaySynth(search: string): Synth {
  const settings = loadAudioSettings(safeStorage());
  const synth = createSynth({
    createContext: audioContextFactory(window as unknown as AudioWindow),
    muted: settings.muted || muteFromQuery(search),
    volume: settings.volume,
    levels: settings.levels,
  });
  for (const g of ['pointerdown', 'keydown', 'click'] as const) {
    window.addEventListener(g, () => synth.unlock(), { once: false, capture: true });
  }
  synth.unlock();
  return synth;
}

/** Everything the host shortcuts and menu act on. */
export interface HostDeps {
  root: HTMLElement;
  synth: Synth;
  renderer: MatchRenderer;
  tier: QualityTier;
  /** Turns adaptive quality on or off. */
  setAutoQuality?: (auto: boolean) => void;
  reducedMotion: boolean;
  /** Skip the victory / awards screen. */
  skip: () => void;
}

/** Applies the reduced-motion choice to the page and the live camera. */
export function applyReducedMotion(renderer: MatchRenderer, reduced: boolean): void {
  document.body.classList.toggle('reduced-motion', reduced);
  renderer.setReducedMotion(reduced);
}

function controlsFor(deps: HostDeps): PauseControls {
  const { synth, renderer } = deps;
  const detected: MenuTier = MENU_TIERS.find((t) => t === deps.tier) ?? 'low';
  let tier: MenuTier | 'auto' = loadPrefs().tier ?? 'auto';
  let reduced = deps.reducedMotion;
  const levels = { ...DEFAULT_LEVELS, ...loadAudioSettings(safeStorage()).levels };
  const saveSound = (): void =>
    saveAudioSettings(safeStorage(), {
      muted: synth.isMuted(),
      volume: synth.getVolume(),
      levels: { ...levels },
    });
  return {
    busLevel: (bus: BusName) => levels[bus],
    setBusLevel: (bus: BusName, v: number) => {
      levels[bus] = Math.min(1, Math.max(0, v));
      synth.setBusLevel(bus, levels[bus]);
      saveSound();
    },
    volume: () => synth.getVolume(),
    setVolume: (v) => {
      synth.setVolume(Math.min(1, Math.max(0, v)));
      saveSound();
    },
    muted: () => synth.isMuted(),
    setMuted: (m) => {
      synth.setMuted(m);
      saveSound();
    },
    tier: () => tier,
    setTier: (t) => {
      tier = t;
      renderer.setTier(t === 'auto' ? detected : t);
      deps.setAutoQuality?.(t === 'auto');
      savePrefs({ ...loadPrefs(), tier: t === 'auto' ? null : t });
    },
    reducedMotion: () => reduced,
    setReducedMotion: (r) => {
      reduced = r;
      applyReducedMotion(renderer, r);
      savePrefs({ ...loadPrefs(), reducedMotion: r });
    },
    toggleFullscreen: () => {
      const done = document.fullscreenElement
        ? document.exitFullscreen()
        : document.documentElement.requestFullscreen();
      void done.catch(() => undefined);
    },
  };
}

/** Host keys: Esc menu, M mute, N music on/off, [ ] volume, F fullscreen, Space/Enter skip the awards. */
export function mountHostControls(deps: HostDeps): { openMenu: () => void } {
  const controls = controlsFor(deps);
  const menu = mountPause(deps.root, controls);
  applyReducedMotion(deps.renderer, deps.reducedMotion);
  window.addEventListener('keydown', (e) => {
    const key = e.key.toLowerCase();
    // While someone plays on this computer, Esc is their pause menu; it only closes this one.
    const playing = document.body.classList.contains('local-play');
    if (key === 'escape') {
      if (!playing || deps.root.querySelector('.pause:not([hidden])')) menu.toggle();
    } else if (key === 'm') controls.setMuted(!controls.muted());
    else if (key === 'n')
      controls.setBusLevel('music', controls.busLevel('music') > 0 ? 0 : DEFAULT_LEVELS.music);
    else if (key === ']' || key === '[')
      controls.setVolume(controls.volume() + (key === ']' ? 0.1 : -0.1));
    else if (key === 'f') controls.toggleFullscreen();
    else if (key === ' ' || key === 'enter') {
      if (!(e.target instanceof HTMLButtonElement)) deps.skip();
    } else return;
    menu.refresh();
  });
  window.addEventListener('snails:host-menu', () => menu.toggle(true));
  return { openMenu: () => menu.toggle(true) };
}
