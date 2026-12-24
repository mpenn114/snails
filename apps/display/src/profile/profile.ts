import type { ServerMessage } from '@snails/protocol';
import { award, type Achievement } from './achievements';
import { Collector } from './collect';
import { CREDITS_HTML } from './credits';
import { injectProfileStyles } from './css';
import { medalSvg } from './icons';
import { addTally, emptyTally, type MatchTally } from './model';
import { loadProfile, saveProfile, trialTotals } from './store';
import { shellHtml } from './shell-view';

/** How long an unlock toast stays (ms). */
const TOAST_MS = 6000;

/** The progression handle: feed it the TV's messages and open its screens. */
export interface ProfileScreens {
  handle(m: ServerMessage): void;
  openShell(): void;
  openAbout(): void;
}

/** Records what happened and returns what it unlocked. */
function record(tally: MatchTally): Achievement[] {
  const { stars, cleared } = trialTotals();
  const result = award(loadProfile(), tally, stars, cleared);
  const profile = tally.ended
    ? { ...result.profile, stats: addTally(result.profile.stats, tally) }
    : result.profile;
  if (result.fresh.length > 0 || tally.ended) saveProfile(profile);
  return result.fresh;
}

/** Longest a pop-up earned at the end of a match waits for the awards screen (ms). */
const HOLD_MS = 20000;

/** Shows a pop-up once the awards screen is up, or after {@link HOLD_MS} if it never is. */
function afterAwards(show: () => void, waited = 0): void {
  if (waited >= HOLD_MS || document.querySelector('.victory:not([hidden]) .awards')) return show();
  setTimeout(() => afterAwards(show, waited + 250), 250);
}

function toast(stack: HTMLElement, a: Achievement): void {
  const el = document.createElement('div');
  el.className = 'pf-toast';
  el.setAttribute('role', 'status');
  el.innerHTML = `${medalSvg(a.id)}<div><b>${a.name}</b>${a.blurb}</div>`;
  stack.appendChild(el);
  setTimeout(() => el.remove(), TOAST_MS);
}

/** A full-screen card with a Back button, closed by it or Escape. */
function screen(root: HTMLElement): (title: string, html: string) => void {
  const el = document.createElement('div');
  el.className = 's-screen';
  el.hidden = true;
  root.appendChild(el);
  const close = (): void => void (el.hidden = true);
  el.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('[data-act="back"]')) close();
  });
  // Capture: Escape closes this card and must not also open the pause menu behind it.
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.key !== 'Escape' || el.hidden) return;
      e.stopImmediatePropagation();
      close();
    },
    { capture: true },
  );
  return (title, html) => {
    el.innerHTML = `<div class="s-card" role="dialog" aria-label="${title}"><div class="pf-top" style="display:flex;justify-content:space-between;align-items:center"><h2 style="margin:0">${title}</h2><button type="button" class="s-btn" data-act="back">Back</button></div>${html}</div>`;
    el.hidden = false;
    el.querySelector<HTMLElement>('[data-act="back"]')?.focus();
  };
}

/** Local progression on the host computer. */
export function mountProfile(
  root: HTMLElement,
  weaponName: (id: string) => string,
): ProfileScreens {
  injectProfileStyles(document);
  const show = screen(root);
  const stack = document.createElement('div');
  stack.className = 'pf-toasts';
  root.appendChild(stack);
  const collector = new Collector();
  let last: MatchTally = emptyTally();
  let done = false;
  return {
    handle: (m) => {
      if (m.type === 'matchStarted') done = false;
      const tally = collector.handle(m);
      if (tally && !done) {
        last = tally;
        done = tally.ended;
        const fresh = record(last);
        const show = (): void => fresh.forEach((a) => toast(stack, a));
        if (tally.ended) afterAwards(show);
        else show();
      } else if (m.type === 'trialState' && m.status === 'won') {
        record(emptyTally()).forEach((a) => toast(stack, a));
      }
    },
    openShell: () =>
      show('Trophy shell', shellHtml(loadProfile(), trialTotals().stars, weaponName)),
    openAbout: () => show('Credits and about', CREDITS_HTML),
  };
}
