import { MatchSettings, type ServerMessage } from '@snails/protocol';
import { hatAvailable } from '../profile/store';
import { bindPads } from './input';
import { injectLocalStyles } from './local-css';
import { createMatchPlay, type MatchPlay } from './match-play';
import { moveFocus } from './overlays';
import type { MatchRenderer } from '@snails/render';
import { startSolo, startTrialSession, type SoloSession } from './session';
import {
  initialSetup,
  reduceSetup,
  toConfig,
  type SetupState,
  type SetupAction,
} from './setup-model';
import { setupHtml } from './setup-view';

/** What solo play needs from the TV. */
export interface LocalPlayDeps {
  root: HTMLElement;
  wsUrl: string;
  renderer?: MatchRenderer;
}

/** Solo and pass-and-play on the TV's own computer. */
export interface LocalPlay {
  openSetup(): void;
  /**
   * Starts a solo trial with the on-screen controls; resolves to its session.
   * @throws Error when the server refuses
   */
  playTrial(trialId: string): Promise<SoloSession>;
  /** Leaves the running match or trial for the title screen. */
  quit(): void;
  /** Feeds the TV's messages (room code and lobby settings). */
  handle(m: ServerMessage): void;
}

class LocalPlayController implements LocalPlay {
  private room = '';
  private settings = MatchSettings.parse({});
  private setup: SetupState | null = null;
  private session: SoloSession | null = null;
  private match: MatchPlay | null = null;
  private status = '';
  private busy = false;
  private stopPads: (() => void) | null = null;
  private readonly screen = document.createElement('div');

  constructor(private readonly deps: LocalPlayDeps) {
    injectLocalStyles(document);
    this.screen.className = 's-screen';
    this.screen.hidden = true;
    deps.root.append(this.screen);
    this.screen.addEventListener('click', (e) => this.click(e));
    this.screen.addEventListener('input', (e) => this.rename(e.target as HTMLInputElement));
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape' && this.setup && !this.busy) this.closeSetup();
    });
  }

  handle(m: ServerMessage): void {
    if (m.type !== 'lobbyState') return;
    this.room = m.roomCode;
    this.settings = m.settings;
    // Another client (or our own toLobby) ended the match: the solo session is over.
    if (m.phase === 'lobby' && this.match) this.quit();
  }

  openSetup(): void {
    if (this.session || !this.room) return;
    this.setup = initialSetup(this.settings, Math.random);
    this.status = '';
    this.screen.hidden = false;
    this.render();
    this.screen.querySelector<HTMLElement>('.s-start')?.focus();
    this.stopPads = bindPads({
      press: (a) => {
        if (a === 'aimDown' || a === 'powerDown' || a === 'turnRight' || a === 'back')
          moveFocus(this.screen, 1);
        else if (a === 'aimUp' || a === 'powerUp' || a === 'turnLeft' || a === 'forward')
          moveFocus(this.screen, -1);
        else if (a === 'jump') (document.activeElement as HTMLElement | null)?.click();
        else if (a === 'cancel') this.closeSetup();
      },
      release: () => {},
      drag: () => {},
      power: () => {},
    });
  }

  async playTrial(trialId: string): Promise<SoloSession> {
    if (this.session) throw new Error('Already playing');
    const session = await startTrialSession(this.deps.wsUrl, this.room, trialId);
    this.play(session, true);
    return session;
  }

  private play(session: SoloSession, trial: boolean): void {
    this.session = session;
    document.body.classList.add('local-play');
    (document.activeElement as HTMLElement | null)?.blur();
    this.match = createMatchPlay({
      root: this.deps.root,
      session,
      trial,
      renderer: this.deps.renderer,
      onQuit: () => this.quit(),
    });
  }

  private closeSetup(): void {
    this.setup = null;
    this.screen.hidden = true;
    this.stopPads?.();
    this.stopPads = null;
  }

  private render(): void {
    if (!this.setup) return;
    const focused = (document.activeElement as HTMLElement | null)?.dataset;
    this.screen.innerHTML = setupHtml(this.setup, this.status, this.busy);
    if (focused?.['act'])
      this.screen
        .querySelector<HTMLElement>(`[data-act="${focused['act']}"][data-v="${focused['v']}"]`)
        ?.focus();
  }

  private rename(input: HTMLInputElement): void {
    const i = Number(input.dataset['i']);
    if (this.setup && input.classList.contains('s-name'))
      this.setup.humans = this.setup.humans.map((n, k) => (k === i ? input.value : n));
  }

  private click(e: Event): void {
    const t = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
    if (!t || !this.setup || this.busy) return;
    const { act, v } = t.dataset;
    if (act === 'back') return this.closeSetup();
    if (act === 'start') return void this.start();
    this.setup = reduceSetup(
      this.setup,
      { act, value: v ?? '' } as SetupAction,
      Math.random,
      hatAvailable,
    );
    this.status = '';
    this.render();
  }

  private async start(): Promise<void> {
    if (!this.setup) return;
    this.busy = true;
    this.status = '';
    this.render();
    try {
      const session = await startSolo(this.deps.wsUrl, this.room, toConfig(this.setup));
      this.closeSetup();
      this.play(session, false);
    } catch (err) {
      this.status = err instanceof Error ? err.message : 'Could not start';
    }
    this.busy = false;
    this.render();
  }

  quit(): void {
    document.body.classList.remove('local-play');
    this.match?.destroy();
    this.match = null;
    const session = this.session;
    this.session = null;
    session?.quit();
  }
}

/**
 * Mounts solo play (hidden until {@link LocalPlay.openSetup}).
 * @param deps root element and websocket URL
 */
export function mountLocalPlay(deps: LocalPlayDeps): LocalPlay {
  return new LocalPlayController(deps);
}
