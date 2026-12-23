import { basePack, trials } from '@snails/content-base';
import { dailyTrial, loadContentPacks, type TrialDefinition } from '@snails/core';
import type { ServerMessage, TrialState } from '@snails/protocol';
import type { MatchRenderer } from '@snails/render';
import { safeStorage } from '../hud/preferences';
import { bindPads } from '../local/input';
import { injectLocalStyles } from '../local/local-css';
import type { LocalPlay } from '../local/local-play';
import type { SoloSession } from '../local/session';
import { moveFocus } from '../local/overlays';
import { isUnlocked, loadProgress, record, saveProgress } from './progress';
import { TrialPlay, type ResultAction } from './trial-play';
import { injectTrialStyles } from './trials-css';
import { selectHtml } from './views';

/** What the trials need from the TV. */
export interface TrialsDeps {
  root: HTMLElement;
  wsUrl: string;
  local: LocalPlay;
  renderer: MatchRenderer;
}

/** Level select and trial play on the TV. */
export interface Trials {
  open(): void;
  /** Feeds the TV's messages. */
  handle(m: ServerMessage): void;
}

const weaponName = (id: string): string =>
  basePack.weapons?.find((w) => w.id === id)?.name ?? id.replace(/^base:/, '').replace(/-/g, ' ');

const kit = (def: TrialDefinition): string =>
  Object.keys(def.loadout).length === 0
    ? 'No weapons: crawl, hop and backflip'
    : Object.entries(def.loadout)
        .map(([id, n]) => `${weaponName(id)} \u00d7${n}`)
        .join(', ');

/** Today's challenge, built on demand (a few simulations); null if the content cannot make one. */
function today(): TrialDefinition | null {
  try {
    const date = new Date().toISOString().slice(0, 10);
    return dailyTrial(date, loadContentPacks([basePack]).registries).trial;
  } catch {
    return null;
  }
}

class TrialsController implements Trials {
  private readonly screen = document.createElement('div');
  private progress = loadProgress(safeStorage());
  private daily: TrialDefinition | null = null;
  private selected: TrialDefinition = trials[0]!;
  private play: TrialPlay | null = null;
  private status = '';
  private busy = false;
  private stopPads: (() => void) | null = null;

  constructor(private readonly deps: TrialsDeps) {
    injectLocalStyles(document);
    injectTrialStyles(document);
    this.screen.className = 's-screen';
    this.screen.hidden = true;
    deps.root.append(this.screen);
    this.screen.addEventListener('click', (e) => this.click(e));
    window.addEventListener('keydown', (e) => this.key(e));
  }

  open(): void {
    this.daily ??= today();
    // Offer the first trial not yet cleared.
    const next = trials.findIndex((t) => !this.progress[t.id]);
    this.selected = trials[next < 0 ? 0 : next]!;
    this.status = '';
    this.screen.hidden = false;
    this.render();
    this.screen.querySelector<HTMLElement>('[data-act="play"]')?.focus();
    this.stopPads ??= bindPads({
      press: (a) => {
        if (a === 'aimDown' || a === 'powerDown' || a === 'turnRight' || a === 'back')
          moveFocus(this.screen, 1);
        else if (a === 'aimUp' || a === 'powerUp' || a === 'turnLeft' || a === 'forward')
          moveFocus(this.screen, -1);
        else if (a === 'jump') (document.activeElement as HTMLElement | null)?.click();
        else if (a === 'cancel') this.close();
      },
      release: () => {},
      drag: () => {},
      power: () => {},
    });
  }

  handle(m: ServerMessage): void {
    // The room went back to the lobby (quit from the pause menu, for instance).
    if (m.type === 'lobbyState' && m.phase === 'lobby') this.end();
  }

  private close(): void {
    this.screen.hidden = true;
    this.stopPads?.();
    this.stopPads = null;
  }

  private end(): void {
    this.play?.destroy();
    this.play = null;
  }

  private key(e: KeyboardEvent): void {
    if (this.screen.hidden) return;
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (e.key === 'Escape') this.close();
    else if (step) {
      e.preventDefault();
      moveFocus(this.screen, step);
    }
  }

  private render(): void {
    const scroll = this.screen.querySelector('.t-list')?.scrollTop ?? 0;
    const focused = (document.activeElement as HTMLElement | null)?.dataset;
    this.screen.innerHTML = selectHtml({
      progress: this.progress,
      selected: this.selected,
      daily: this.daily,
      weaponNames: kit(this.selected),
      status: this.status,
      busy: this.busy,
    });
    const list = this.screen.querySelector('.t-list');
    if (list) list.scrollTop = scroll;
    if (focused?.['trial'])
      this.screen.querySelector<HTMLElement>(`[data-trial="${focused['trial']}"]`)?.focus();
  }

  private click(e: Event): void {
    const t = (e.target as HTMLElement).closest<HTMLElement>('[data-trial],[data-act]');
    if (!t || this.busy) return;
    const id = t.dataset['trial'];
    if (id) {
      const found = [...trials, ...(this.daily ? [this.daily] : [])].find((d) => d.id === id);
      if (found) this.selected = found;
      this.render();
    } else if (t.dataset['act'] === 'back') this.close();
    else if (t.dataset['act'] === 'play') void this.start(this.selected);
  }

  private async start(def: TrialDefinition): Promise<void> {
    this.busy = true;
    this.status = '';
    this.render();
    try {
      const session = await this.deps.local.playTrial(def.id);
      this.selected = def;
      this.close();
      this.watch(def, session);
    } catch (err) {
      this.status = err instanceof Error ? err.message : 'Could not start';
    }
    this.busy = false;
    this.render();
  }

  private watch(def: TrialDefinition, session: SoloSession): void {
    this.end();
    this.play = this.overlay(def, session);
  }

  private overlay(def: TrialDefinition, session: SoloSession): TrialPlay {
    const index = trials.indexOf(def);
    return new TrialPlay({
      root: this.deps.root,
      renderer: this.deps.renderer,
      session,
      def,
      hasNext: index >= 0 && index + 1 < trials.length,
      onResult: (s) => this.save(def, s),
      onChoose: (a) => this.choose(def, session, a),
    });
  }

  private save(def: TrialDefinition, s: TrialState): void {
    this.progress = record(this.progress, def, s);
    saveProgress(safeStorage(), this.progress);
  }

  private choose(def: TrialDefinition, session: SoloSession, action: ResultAction): void {
    const host = session.players[0];
    if (action === 'retry') return host?.send({ type: 'startTrial', trialId: def.id });
    const at = trials.indexOf(def);
    const next = trials[at + 1];
    if (action === 'next' && next && isUnlocked(trials, this.progress, at + 1)) {
      this.selected = next;
      this.watch(next, session);
      host?.send({ type: 'startTrial', trialId: next.id });
      return;
    }
    this.end();
    this.deps.local.quit();
    if (action === 'list') this.open();
  }
}

/**
 * Mounts the trials (hidden until {@link Trials.open}).
 * @param deps root element, websocket URL, local play and renderer
 */
export function mountTrials(deps: TrialsDeps): Trials {
  return new TrialsController(deps);
}
