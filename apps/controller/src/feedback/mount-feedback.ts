import type { ControllerClient } from '../net/client';
import { safeStorage } from '../platform/ios';
import { whenLoaded } from '../view/load-gate';
import { AUDIO_CHANGED_EVENT, audioContextFactory, createAudioEngine } from './audio';
import type { AudioEngine, AudioWindow } from './audio';
import { createCuePlanner } from './cues';
import type { CuePlanner } from './cues';
import { BTN_CLASS, SLOT_RIGHT } from '../shell/layers';
import { browserHapticsEnv, buzz, playHaptic } from './haptics';
import type { HapticsEnv } from './haptics';

/** Click handler: a soft tick for buttons, a distinct one for weapon tiles (not mute, jump or fire). */
function bindClickCues(audio: AudioEngine, mute: () => HTMLElement): () => void {
  const onClick = (ev: Event): void => {
    const t = ev.target instanceof Element ? ev.target.closest('button') : null;
    if (!t || t === mute() || t.matches('.ctl-jump, .ctl-fire')) return;
    audio.play({ kind: t.closest('.ctl-grid') ? 'select' : 'click', own: false });
  };
  // Buzz on touch-down, so it lands with the press rather than on release.
  const onDown = (ev: Event): void => {
    const t = ev.target instanceof Element ? ev.target.closest('button') : null;
    if (t && !t.disabled) buzz('press');
  };
  document.addEventListener('click', onClick, true);
  document.addEventListener('pointerdown', onDown, true);
  return () => {
    document.removeEventListener('click', onClick, true);
    document.removeEventListener('pointerdown', onDown, true);
  };
}

/** Feeds server messages through the planner to audio and haptics; returns the unsubscriber. */
function bindMessages(
  client: ControllerClient,
  planner: CuePlanner,
  audio: AudioEngine,
  haptics: HapticsEnv,
): () => void {
  const onMsg = (msg: Parameters<typeof planner.plan>[0]): void => {
    for (const cue of planner.plan(msg)) {
      const signal = (): void => {
        audio.play(cue);
        playHaptic(cue, haptics);
      };
      // "Your turn" is no use behind the loading screen.
      if (cue.kind === 'turnStart') whenLoaded(signal);
      else signal();
    }
  };
  const offs = (
    ['lobbyState', 'matchStarted', 'snapshot', 'turnStart', 'turnTimer', 'eventBatch'] as const
  ).map((t) => client.on(t, onMsg));
  return () => offs.forEach((off) => off());
}

/**
 * Wires haptic + audio cues to server messages and adds a small mute toggle. Audio unlocks on
 * the first pointerdown. Returns a disposer.
 */
export function mountFeedback(
  parent: HTMLElement,
  client: ControllerClient,
  playerId: string | null,
): () => void {
  const planner = createCuePlanner(playerId);
  const audio = createAudioEngine(
    audioContextFactory(window as unknown as AudioWindow),
    safeStorage(),
  );
  const haptics = browserHapticsEnv(navigator, window);
  const offMsgs = bindMessages(client, planner, audio, haptics);
  const offClicks = bindClickCues(audio, () => btn);
  // Unlock must run synchronously inside a gesture. iOS only counts touchend/pointerup/click as
  // activation (not pointerdown or touchstart), so listen to all and keep trying until running.
  const GESTURES = ['pointerdown', 'pointerup', 'touchend', 'click'] as const;
  const unlock = (): void => {
    audio.unlock();
    if (audio.isUnlocked()) GESTURES.forEach((g) => window.removeEventListener(g, unlock, true));
  };
  GESTURES.forEach((g) => window.addEventListener(g, unlock, true));
  const onVisible = (): void => {
    if (!document.hidden) audio.unlock();
  };
  document.addEventListener('visibilitychange', onVisible);
  window.addEventListener('pageshow', onVisible);
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = BTN_CLASS;
  const label = (): void => {
    btn.textContent = audio.isMuted() ? '\u{1F507}' : '\u{1F50A}';
    btn.setAttribute('aria-label', audio.isMuted() ? 'Unmute' : 'Mute');
  };
  btn.addEventListener('click', () => {
    audio.setMuted(!audio.isMuted());
    label();
  });
  label();
  (document.getElementById(SLOT_RIGHT) ?? parent).append(btn);
  const onAudioChanged = (): void => {
    audio.syncFromStorage();
    label();
  };
  window.addEventListener(AUDIO_CHANGED_EVENT, onAudioChanged);

  return () => {
    window.removeEventListener(AUDIO_CHANGED_EVENT, onAudioChanged);
    offClicks();
    offMsgs();
    GESTURES.forEach((g) => window.removeEventListener(g, unlock, true));
    document.removeEventListener('visibilitychange', onVisible);
    window.removeEventListener('pageshow', onVisible);
    btn.remove();
    audio.dispose();
  };
}
