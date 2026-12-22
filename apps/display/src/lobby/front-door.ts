import type { ClientMessage, ServerMessage } from '@snails/protocol';
import type { MatchRenderer } from '@snails/render';
import { createDiorama } from './diorama';
import type { LobbyScreen } from './lobby-view';
import { MATCH_ACTION_EVENT, type MatchAction } from './match-actions';
import { mountTrials } from '../trials/trials';
import { mountLocalPlay } from '../local/local-play';

/** The TV connection as the front door uses it. */
export interface TvConnection {
  onMessage: (m: ServerMessage) => void;
  send(m: ClientMessage): void;
}

/** What the front door needs from the app. */
export interface FrontDoorDeps {
  root: HTMLElement;
  renderer: MatchRenderer;
  client: TvConnection;
  lobby: LobbyScreen;
  wsUrl: string;
  still: boolean;
  /** Ends the TV's victory sequence when someone asks for the lobby. */
  dismissVictory(): void;
}

/** The message for a match action. */
export function actionMessage(action: MatchAction): ClientMessage {
  return action === 'lobby'
    ? { type: 'toLobby' }
    : { type: 'rematch', newMap: action === 'newMap' };
}

/**
 * Everything around a match on the TV: the living title diorama, solo play on this computer and
 * the rematch hook. Wraps the connection's message handler, so mount it after the others.
 */
export function mountFrontDoor(deps: FrontDoorDeps): void {
  const diorama = createDiorama({ renderer: deps.renderer, still: deps.still });
  const local = mountLocalPlay({ root: deps.root, wsUrl: deps.wsUrl });
  deps.lobby.onSolo(() => local.openSetup());
  const trials = mountTrials({
    root: deps.root,
    wsUrl: deps.wsUrl,
    local,
    renderer: deps.renderer,
  });
  deps.lobby.onTrials(() => trials.open());
  window.addEventListener(MATCH_ACTION_EVENT, (e) =>
    deps.client.send(actionMessage((e as CustomEvent<MatchAction>).detail)),
  );
  let inMatch = false;
  const previous = deps.client.onMessage;
  deps.client.onMessage = (m) => {
    previous(m);
    if (m.type === 'lobbyState' && m.phase === 'lobby') {
      // Nothing should celebrate over the title screen: skip the rest of the end sequence.
      if (inMatch) {
        deps.dismissVictory();
        deps.dismissVictory();
      }
      inMatch = false;
      diorama.show(m.settings.mapStyle);
    } else if (m.type === 'matchStarted') {
      inMatch = true;
      diorama.stop();
    }
    local.handle(m);
    trials.handle(m);
  };
}
