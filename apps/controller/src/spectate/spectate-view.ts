import type { ServerMessage } from '@snails/protocol';
import { iconSvg, teamGlyphForColour } from '@snails/render';
import type { ControllerClient } from '../net/client';
import { whenLoaded } from '../view/load-gate';
import { deriveView, initialSpectate, reduceSpectate } from './spectate-model';
import { SLOT_LEFT, SLOT_TOP } from '../shell/layers';
import { mountReactions } from './reactions';
import { waitTips } from './wait-tips';
import { inkOn } from '../shell/team-ink';
import { safeStorage } from '../platform/ios';
import { SPECTATE_CSS } from './spectate.css';
import type { SpectateState, SpectateView } from './spectate-model';

const HTML = `<div class="spec-banner"><span class="spec-glyph" aria-hidden="true"></span><span class="spec-text"><span class="spec-title"></span><span class="spec-hint"></span></span></div>
  <ul class="spec-hp" aria-label="My snails"></ul><div class="spec-flash">YOUR TURN!</div>
  <div class="spec-wait" aria-live="polite"><h2></h2><p></p><ol class="spec-order" aria-label="Turn order"></ol></div>
  <div class="spec-end">${iconSvg('ui:trophy')}<span class="spec-endtitle"></span><small>Waiting for the lobby to resume</small></div>`;

function snailRow(s: SpectateView['mySnails'][number], max: number): HTMLElement {
  const li = document.createElement('li');
  const hp = s.hp ?? max;
  li.innerHTML = `<span></span><span></span><i><b></b></i>`;
  const [name, value] = li.querySelectorAll('span');
  if (name) name.textContent = s.name;
  if (value) value.textContent = String(s.hp ?? '?');
  (li.querySelector('b') as HTMLElement).style.width = `${Math.min(100, (100 * hp) / max)}%`;
  li.classList.toggle('low', hp <= max * 0.35);
  li.classList.toggle('dead', s.hp !== null && s.hp <= 0);
  return li;
}

/** The waiting card: who is playing, when it is my turn, and the play order. */
function paintWait(card: HTMLElement, v: SpectateView): void {
  card.style.display = v.kind === 'waiting' ? '' : 'none';
  if (v.kind !== 'waiting') return;
  const active = v.order[0];
  (card.querySelector('h2') as HTMLElement).textContent = v.hint || 'Sit tight';
  (card.querySelector('p') as HTMLElement).textContent = active
    ? `${active.name} is playing. Plan your research while you wait.`
    : '';
  (card.querySelector('ol') as HTMLElement).replaceChildren(
    ...v.order.slice(0, 6).map((t) => {
      const li = document.createElement('li');
      li.className = `${t.active ? 'active' : ''} ${t.mine ? 'mine' : ''}`;
      li.style.setProperty('--c', t.colour);
      li.innerHTML = '<i aria-hidden="true"></i><span></span>';
      li.style.setProperty('--on', inkOn(t.colour));
      (li.querySelector('i') as HTMLElement).textContent = teamGlyphForColour(t.colour) ?? '';
      (li.querySelector('span') as HTMLElement).textContent = t.mine ? 'You' : t.name;
      return li;
    }),
  );
}

function paint(q: (sel: string) => HTMLElement, v: SpectateView, maxHp: number): void {
  const banner = q('.spec-banner');
  banner.style.display = v.kind === 'waiting' || v.kind === 'myTurn' ? '' : 'none';
  banner.style.setProperty('--c', v.colour ?? '#888');
  banner.style.setProperty('--on', inkOn(v.colour ?? '#888888'));
  const glyph = teamGlyphForColour(v.colour);
  q('.spec-glyph').textContent = glyph ?? '';
  q('.spec-glyph').style.display = glyph ? '' : 'none';
  // The acting snail goes on the second line so the team name is not cut off on narrow phones.
  const [team = '', snail = ''] = v.title.split(' — ');
  q('.spec-title').textContent = v.kind === 'myTurn' ? 'Your turn!' : team;
  q('.spec-hint').textContent = v.kind === 'myTurn' ? '' : snail;
  const hp = q('.spec-hp');
  hp.style.display = v.kind === 'hidden' ? 'none' : '';
  hp.replaceChildren(...v.mySnails.map((s) => snailRow(s, maxHp)));
  paintWait(q('.spec-wait'), v);
  q('.spec-end').classList.toggle('on', v.kind === 'ended');
  q('.spec-endtitle').textContent = v.title;
}

/** Looks the parts up once and moves the banner and snail list into the shell's slots. */
function adoptParts(root: HTMLElement): (sel: string) => HTMLElement {
  const parts = new Map<string, HTMLElement>();
  for (const sel of [
    '.spec-banner',
    '.spec-glyph',
    '.spec-title',
    '.spec-hint',
    '.spec-wait',
    '.spec-hp',
    '.spec-end',
    '.spec-endtitle',
  ]) {
    parts.set(sel, root.querySelector(sel) as HTMLElement);
  }
  const q = (sel: string): HTMLElement => parts.get(sel) as HTMLElement;
  document.getElementById(SLOT_TOP)?.append(q('.spec-banner'));
  document.getElementById(SLOT_LEFT)?.append(q('.spec-hp'));
  return q;
}

/**
 * Mounts the spectating banner, own-team health list, "YOUR TURN!" flash and match-end screen.
 * Returns a disposer. `onBackToLobby` fires when the lobby resumes after a finished match.
 */
export function mountSpectate(
  parent: HTMLElement,
  client: ControllerClient,
  playerId: string | null,
  onBackToLobby: () => void = () => undefined,
): () => void {
  const style = document.createElement('style');
  style.textContent = SPECTATE_CSS;
  const root = document.createElement('div');
  root.className = 'spec';
  root.innerHTML = HTML;
  parent.append(style, root);
  const q = adoptParts(root);
  const tips = waitTips(q('.spec-wait'), safeStorage() ?? null);
  const offReactions = playerId ? mountReactions(q('.spec-wait'), client, playerId) : null;
  let state: SpectateState = initialSpectate(playerId);
  let timer: ReturnType<typeof setTimeout> | undefined;
  // Highest health seen (health bars are relative to it).
  let maxHp = 1;
  const flash = root.querySelector('.spec-flash') as HTMLElement;
  const apply = (msg: ServerMessage): void => {
    const prev = state;
    state = reduceSpectate(state, msg);
    if (prev.phase !== 'lobby' && state.phase === 'lobby') onBackToLobby();
    if (state.flashSeq !== prev.flashSeq) {
      // After any loading screen, so the banner is actually seen.
      whenLoaded(() => {
        flash.classList.add('on');
        clearTimeout(timer);
        timer = setTimeout(() => flash.classList.remove('on'), 1200);
      });
    }
    const view = deriveView(state);
    maxHp = Math.max(maxHp, ...view.mySnails.map((n) => n.hp ?? 0));
    paint(q, view, maxHp);
    tips(view.kind === 'waiting');
  };
  const offs = [
    client.on('lobbyState', apply),
    client.on('matchStarted', apply),
    client.on('turnStart', apply),
    client.on('snapshot', apply),
    client.on('eventBatch', apply),
  ];
  paint(q, deriveView(state), maxHp);
  return () => {
    offs.forEach((off) => off());
    clearTimeout(timer);
    offReactions?.();
    q('.spec-banner').remove();
    q('.spec-hp').remove();
    root.remove();
    style.remove();
  };
}
