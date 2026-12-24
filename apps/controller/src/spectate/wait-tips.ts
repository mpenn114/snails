import { coachWanted } from '../controls/coach-steps';
import type { CoachStorage } from '../controls/coach-steps';

const KEY = 'snails.waitTips';

/** What a player can do while others play, one line each. */
export const WAIT_TIPS = [
  'Tap the flask to research new weapons.',
  'Call Hit, Miss or Kill to win points.',
] as const;

/**
 * The first time a player is waiting, shows {@link WAIT_TIPS} on the waiting card; never again
 * after that wait.
 */
export function waitTips(card: HTMLElement, storage: CoachStorage | null): (on: boolean) => void {
  const list = document.createElement('ul');
  list.className = 'spec-tips';
  list.hidden = true;
  for (const tip of WAIT_TIPS) list.appendChild(document.createElement('li')).textContent = tip;
  card.querySelector('p')?.after(list);
  let seen = !coachWanted(location.search, navigator.webdriver) || storage === null;
  try {
    seen ||= storage?.getItem(KEY) === '1';
  } catch {
    seen = true;
  }
  return (on) => {
    if (!on) {
      list.hidden = true;
      card.classList.remove('tips');
      return;
    }
    if (seen) return;
    seen = true;
    list.hidden = false;
    card.classList.add('tips');
    try {
      storage?.setItem(KEY, '1');
    } catch {
      // Private browsing: shown again next time.
    }
  };
}
