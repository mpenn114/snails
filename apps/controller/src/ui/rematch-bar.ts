import type { ServerMessage } from '@snails/protocol';
import type { ControllerClient } from '../net/client';

const CSS = `
.again{position:fixed;left:0;right:0;bottom:0;z-index:2;pointer-events:auto;display:flex;flex-direction:column;gap:8px;
  padding:14px 16px max(16px,env(safe-area-inset-bottom));font-family:var(--snl-font);color:var(--snl-paper);text-align:center;
  background:linear-gradient(0deg,#2b2245 70%,rgba(43,34,69,0));animation:again-in .4s cubic-bezier(.2,1.4,.4,1) 1.2s both}
.again[hidden]{display:none}
@keyframes again-in{from{opacity:0;transform:translateY(40px)}}
.again button{font-family:inherit;font-weight:900;font-size:var(--snl-text-l);min-height:54px;border:0;border-radius:999px;color:var(--snl-paper);background:#4a3a6b;box-shadow:0 4px 0 rgba(0,0,0,.35);touch-action:manipulation}
.again button.go{background:linear-gradient(180deg,#ffd27a,var(--snl-accent));color:var(--snl-ink)}
.again .two{display:grid;grid-template-columns:1fr 1fr;gap:8px}
@media (prefers-reduced-motion:reduce){.again{animation:none}}
`;

const HOST = `<button type="button" class="go" data-again="rematch">Rematch!</button>
  <div class="two"><button type="button" data-again="newMap">New map</button><button type="button" data-again="lobby">Lobby</button></div>`;
const GUEST = '<p>Waiting for the host to start the next round&hellip;</p>';

/** Whether an event batch ends the match. */
export function endsMatch(m: Extract<ServerMessage, { type: 'eventBatch' }>): boolean {
  return m.events.some((e) => e.type === 'matchEnded');
}

/**
 * One-tap rematch, new map or lobby on the phone once a match ends (buttons for the host only).
 * @param parent the shell's modal layer
 * @param client this phone's connection
 * @param playerId this phone's player id
 * @returns a disposer
 */
export function mountRematchBar(
  parent: HTMLElement,
  client: ControllerClient,
  playerId: string,
): () => void {
  const style = Object.assign(document.createElement('style'), { textContent: CSS });
  const el = document.createElement('div');
  el.className = 'again';
  el.hidden = true;
  parent.append(style, el);
  let host: string | null = null;
  const hide = (): void => {
    el.hidden = true;
  };
  el.addEventListener('click', (e) => {
    const what = (e.target as HTMLElement).closest<HTMLElement>('[data-again]')?.dataset['again'];
    if (what === 'lobby') client.send({ type: 'toLobby' });
    else if (what) client.send({ type: 'rematch', newMap: what === 'newMap' });
  });
  const offs = [
    client.on('lobbyState', (s) => {
      host = s.hostId;
      if (s.phase === 'lobby') hide();
    }),
    client.on('matchStarted', hide),
    client.on('eventBatch', (m) => {
      if (!endsMatch(m)) return;
      el.innerHTML = host === playerId ? HOST : GUEST;
      el.hidden = false;
    }),
  ];
  return () => {
    offs.forEach((off) => off());
    el.remove();
    style.remove();
  };
}
