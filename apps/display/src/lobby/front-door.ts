import type { ClientMessage, ServerMessage } from '@snails/protocol';
import type { InsetRenderer, MatchRenderer } from '@snails/render';
import { bindPads } from '../local/input';
import { moveFocus } from '../local/overlays';
import { basePack } from '@snails/content-base';
import { loadContentPacks } from '@snails/core';
import { mountProfile, type ProfileScreens } from '../profile/profile';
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
  /** The TV's WebGL renderer, once a match has one. */
  gl(): InsetRenderer | null;
  /** Ends the TV's victory sequence when someone asks for the lobby. */
  dismissVictory(): void;
}

/** The message for a match action. */
export function actionMessage(action: MatchAction): ClientMessage {
  return action === 'lobby'
    ? { type: 'toLobby' }
    : { type: 'rematch', newMap: action === 'newMap' };
}

/** Lets a gamepad pick a button on the title screen (the other screens bind their own). */
function bindTitlePad(root: HTMLElement): void {
  bindPads({
    press: (a) => {
      const title = root.querySelector<HTMLElement>('.lobby');
      const covered = root.querySelector('.s-screen:not([hidden])');
      if (!title || title.hidden || covered || document.body.classList.contains('local-play'))
        return;
      if (a === 'turnRight' || a === 'aimDown' || a === 'back') moveFocus(title, 1);
      else if (a === 'turnLeft' || a === 'aimUp' || a === 'forward') moveFocus(title, -1);
      else if (a === 'jump') (document.activeElement as HTMLElement | null)?.click();
    },
    release: () => {},
    drag: () => {},
    power: () => {},
  });
}

/** A name for a weapon this build no longer has: never show a raw id. */
const readable = (id: string): string =>
  (id.split(':').pop() ?? id).replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase());

/** Stats, achievements and credits, with their buttons on the title screen. */
function mountProgression(root: HTMLElement, lobby: LobbyScreen): ProfileScreens {
  const weapons = loadContentPacks([basePack]).registries.weapons;
  const profile = mountProfile(root, (id) => weapons.get(id)?.name ?? readable(id));
  lobby.onTrophies(() => profile.openShell());
  lobby.onAbout(() => profile.openAbout());
  return profile;
}

/**
 * Everything around a match on the TV: the living title diorama, solo play on this computer and
 * the rematch hook. Wraps the connection's message handler, so mount it after the others.
 */
export function mountFrontDoor(deps: FrontDoorDeps): void {
  const diorama = createDiorama({ renderer: deps.renderer, still: deps.still });
  const local = mountLocalPlay({
    root: deps.root,
    wsUrl: deps.wsUrl,
    view: { renderer: deps.renderer, gl: deps.gl },
  });
  deps.lobby.onSolo(() => local.openSetup());
  bindTitlePad(deps.root);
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
  const profile = mountProgression(deps.root, deps.lobby);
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
    // Last, so a trial's stars are saved before achievements look at them.
    profile.handle(m);
  };
}
