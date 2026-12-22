import { EMOTES, EMOTE_COOLDOWN_MS } from '@snails/protocol';
import type { PredictionCall, PredictionResult } from '@snails/protocol';
import { iconSvg } from '@snails/render';
import type { ControllerClient } from '../net/client';

const CALLS: readonly { call: PredictionCall; label: string }[] = [
  { call: 'hit', label: 'Hit' },
  { call: 'miss', label: 'Miss' },
  { call: 'kill', label: 'Kill' },
];
const NAMES: Record<string, string> = {
  laugh: 'Laugh',
  gasp: 'Gasp',
  taunt: 'Taunt',
  love: 'Love',
  cry: 'Cry',
  applause: 'Applause',
  sleepy: 'Sleepy',
  salty: 'Salty',
};

/** One line about how my call went, or null when I am not on the board. */
export function scoreLine(result: PredictionResult, playerId: string): string | null {
  const me = result.standings.find((s) => s.playerId === playerId);
  if (!me) return null;
  const word =
    !me.call || result.outcome === 'void'
      ? ''
      : me.call === result.outcome
        ? 'Called it! '
        : 'Not this time. ';
  const streak = me.streak > 1 ? `, ${me.streak} in a row` : '';
  return `${word}${me.points} pts${streak}`;
}

const HTML = `<div class="rx-predict" role="group" aria-label="Predict this shot">
  ${CALLS.map((c) => `<button type="button" data-call="${c.call}" aria-pressed="false">${c.label}</button>`).join('')}</div>
  <p class="rx-score" aria-live="polite">Call the shot for points</p>
  <div class="rx-emotes" role="group" aria-label="React">
  ${EMOTES.map((e) => `<button type="button" data-emote="${e}" aria-label="${NAMES[e] ?? e}">${iconSvg(`emote:${e}`)}</button>`).join('')}</div>`;

/** Adds the prediction row and emote grid to the waiting card; returns a disposer. */
export function mountReactions(
  card: HTMLElement,
  client: ControllerClient,
  playerId: string,
): () => void {
  const root = document.createElement('div');
  root.className = 'rx';
  root.innerHTML = HTML;
  card.append(root);
  const calls = [...root.querySelectorAll<HTMLButtonElement>('[data-call]')];
  const emotes = [...root.querySelectorAll<HTMLButtonElement>('[data-emote]')];
  const score = root.querySelector('.rx-score') as HTMLElement;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let called = false;
  let open = true;
  const paint = (): void => calls.forEach((b) => (b.disabled = called || !open));
  calls.forEach((b) =>
    b.addEventListener('click', () => {
      called = true;
      b.setAttribute('aria-pressed', 'true');
      client.send({ type: 'predict', call: b.dataset.call as PredictionCall });
      paint();
    }),
  );
  emotes.forEach((b) =>
    b.addEventListener('click', () => {
      client.send({ type: 'emote', emote: b.dataset.emote as (typeof EMOTES)[number] });
      emotes.forEach((e) => (e.disabled = true));
      timer = setTimeout(() => emotes.forEach((e) => (e.disabled = false)), EMOTE_COOLDOWN_MS);
    }),
  );
  const offs = [
    client.on('turnStart', () => {
      called = false;
      open = true;
      calls.forEach((b) => b.setAttribute('aria-pressed', 'false'));
      paint();
    }),
    client.on('eventBatch', (m) => {
      for (const e of m.events) {
        if (e.type === 'phaseChanged') open = e.to === 'intro' || e.to === 'action';
      }
      paint();
    }),
    client.on('predictionResult', (m) => {
      score.textContent = scoreLine(m, playerId) ?? score.textContent;
    }),
  ];
  return () => {
    offs.forEach((off) => off());
    clearTimeout(timer);
    root.remove();
  };
}
