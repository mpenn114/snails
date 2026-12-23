import type { WireTeamEntry } from '@snails/protocol';
import type { Action } from './bindings';
import type { LocalPlayer } from './player-client';
import { researchHtml } from './research-panel';

/** What the menus need. */
export interface OverlayDeps {
  host(): LocalPlayer | undefined;
  /** Whose research tree opens. */
  researcher(): LocalPlayer | undefined;
  research(playerId: string): { setting: 'on' | 'fast'; entry: WireTeamEntry | undefined };
  quit(): void;
  trial?: boolean;
}

/** Pause menu, research panel and end-of-match bar. */
export interface Overlays {
  /** True while a modal (menu or research) has the keyboard. */
  readonly open: boolean;
  /** Gives the overlay first refusal of an action; true when it used it. */
  press(a: Action): boolean;
  toggleMenu(): void;
  toggleResearch(): void;
  showEnd(winner: string | null): void;
  close(): void;
}

const button = (act: string, label: string, primary = false): string =>
  `<button type="button" class="s-btn${primary ? ' primary' : ''}" data-act="${act}">${label}</button>`;

const menuHtml = (trial: boolean): string =>
  `<div class="lh-box"><h2>Paused</h2><p>The turn clock keeps running.</p>${button('close', 'Resume', true)}` +
  button('rematch', trial ? 'Restart trial' : 'Restart this map') +
  (trial ? '' : button('newMap', 'New map')) +
  `${button('settings', 'Sound &amp; graphics')}${button('quit', 'Quit to title')}</div>`;

const endBar = (winner: string | null): string =>
  `<div class="lh-end" aria-label="${winner === null ? 'Draw' : 'Match over'}">${button('rematch', 'Rematch', true)}${button('newMap', 'New map')}${button('quit', 'Title screen')}</div>`;

/** Moves keyboard focus among the buttons of `box`. */
export function moveFocus(box: ParentNode, step: number): void {
  const list = [...box.querySelectorAll<HTMLElement>('button:not([disabled]), input')];
  const at = list.indexOf(document.activeElement as HTMLElement);
  list[(at + step + list.length) % Math.max(1, list.length)]?.focus();
}

/** Which way a button moves the focus through a menu (0 for none). */
function focusStep(a: string): number {
  if (['aimDown', 'powerDown', 'turnRight', 'back'].includes(a)) return 1;
  return ['aimUp', 'powerUp', 'turnLeft', 'forward'].includes(a) ? -1 : 0;
}

/**
 * Creates the overlays inside the HUD root.
 * @param parent HUD root
 * @param deps actions and data
 */
export function createOverlays(parent: HTMLElement, deps: OverlayDeps): Overlays {
  const el = parent.appendChild(document.createElement('div'));
  let kind: 'menu' | 'research' | 'end' | null = null;
  const close = (): void => {
    kind = null;
    el.className = '';
    el.innerHTML = '';
  };
  const show = (k: 'menu' | 'research' | 'end', html: string): void => {
    kind = k;
    el.className = k === 'end' ? '' : 'lh-modal';
    el.innerHTML = html;
    el.querySelector<HTMLElement>('button')?.focus();
  };
  const research = (): void => {
    const who = deps.researcher();
    if (deps.trial || !who) return;
    const data = deps.research(who.id);
    show('research', `<div class="lh-box">${researchHtml(data.setting, data.entry)}</div>`);
  };
  el.addEventListener('click', (e) => {
    const t = (e.target as HTMLElement).closest('button');
    if (!t) return;
    const { act, tech, state } = t.dataset;
    if (tech) {
      const type = state === 'queued' || state === 'active' ? 'cancelResearch' : 'queueResearch';
      if (state === 'available' || type === 'cancelResearch')
        deps.researcher()?.send({ type, techId: tech });
      return void window.setTimeout(() => kind === 'research' && research(), 250);
    }
    if (act === 'close') close();
    else if (act === 'settings') {
      close();
      window.dispatchEvent(new CustomEvent('snails:host-menu'));
    } else if (act === 'quit') deps.quit();
    else if (act === 'rematch' || act === 'newMap') {
      deps.host()?.send({ type: 'rematch', newMap: act === 'newMap' });
      close();
    }
  });
  return {
    get open() {
      return kind === 'menu' || kind === 'research';
    },
    press(a) {
      if (kind === null) return false;
      if (a === 'menu' && kind !== 'end') close();
      else if (a === 'research' && kind === 'research') close();
      else if (focusStep(a)) moveFocus(el, focusStep(a));
      else if (a === 'jump') (document.activeElement as HTMLElement | null)?.click();
      else if (a === 'cancel' && kind !== 'end') close();
      return true;
    },
    toggleMenu: () => (kind === 'menu' ? close() : show('menu', menuHtml(deps.trial === true))),
    toggleResearch: () => (kind === 'research' ? close() : research()),
    showEnd: (winner) => show('end', endBar(winner)),
    close,
  };
}
