import { esc, safeColour } from './text';
import { weaponIcon, weaponName } from './weapons';

/** Contents of the turn intro banner. */
export interface TurnIntro {
  snail: string;
  team: string;
  colour: string;
  round: number;
}

/** "GARY'S TURN" (no doubled s for names ending in s). */
export function turnTitle(snail: string): string {
  return `${snail}${/s$/i.test(snail) ? "'" : "'s"} turn`;
}

/** Turn banner markup. */
export function turnBannerHtml(t: TurnIntro): string {
  return (
    `<div class="turnbanner" style="--tc:${safeColour(t.colour)}"><div class="band"></div><div class="stripes"></div>` +
    `<div class="words"><div class="small">Round ${t.round} \u2022 ${esc(t.team)}</div>` +
    `<div class="big display">${esc(turnTitle(t.snail))}</div></div></div>`
  );
}

/** Weapon callout markup. */
export function calloutHtml(weaponId: string, snail: string, colour: string): string {
  return (
    `<div class="callout plate" style="--tc:${safeColour(colour)}">${weaponIcon(weaponId)}` +
    `<div><small>${esc(snail)} fires</small><b>${esc(weaponName(weaponId))}</b></div></div>`
  );
}

/** Sudden death slam screen. */
export function suddenDeathHtml(notice: string): string {
  const sub = notice.replace(/^Sudden death!\s*/i, '');
  return `<div class="sd-stamp"><div class="big display">Sudden death</div><div class="small">${esc(sub)}</div></div>`;
}

/** A slot that shows one piece of markup and clears itself after `ms`. */
export function createSlot(
  root: HTMLElement,
  className = '',
): {
  show: (html: string, ms: number) => void;
  clear: () => void;
} {
  const el = document.createElement('div');
  if (className) el.className = className;
  root.appendChild(el);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const clear = (): void => {
    clearTimeout(timer);
    el.innerHTML = '';
  };
  return {
    show: (html, ms) => {
      clear();
      el.innerHTML = html;
      timer = setTimeout(clear, ms);
    },
    clear,
  };
}
