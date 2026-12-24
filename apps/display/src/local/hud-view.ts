import { iconSvg } from '@snails/render';
import type { WeaponLike } from '@snails/protocol';
import { fireLabel } from '@snails/protocol';

const esc = (s: string): string =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** Weapon slots visible at once (number keys 1-9). */
export const SLOTS = 9;

/** A weapon as shown in the bar. */
export interface SlotWeapon {
  weapon: WeaponLike;
  /** Uses left (Infinity for unlimited). */
  stock: number;
}

/** What the control HUD shows. */
export interface HudState {
  /** Line at the top of the bar. */
  status: string;
  colour: string;
  seconds: number | null;
  /** The person at the computer is commanding. */
  mine: boolean;
  weapons: SlotWeapon[];
  selected: string | null;
  angle: number;
  power: number | null;
  /** The set power a click fires with. */
  level?: number;
  /** Whether the player is aiming. */
  /** Rock at point blank would stop the shot. */
  blocked?: boolean;
  /** A shot was just refused for that reason. */
  refused?: boolean;
  aiming?: boolean;
  /** Power of the team's last shot (0..1). */
  lastPower?: number | undefined;
  /** Whether the research tree exists in this match. */
  research?: boolean;
  /** Suggested research while the person at the computer has none on the go. */
  picks?: readonly { id: string; name: string }[];
}

/** First visible weapon index so that the selected one is on screen. */
export function windowStart(count: number, selected: number): number {
  return Math.max(0, Math.min(selected - Math.floor(SLOTS / 2), count - SLOTS));
}

function weaponsHtml(s: HudState): string {
  const at = Math.max(
    0,
    s.weapons.findIndex((w) => w.weapon.id === s.selected),
  );
  const from = windowStart(s.weapons.length, at);
  return s.weapons
    .slice(from, from + SLOTS)
    .map(({ weapon, stock }, i) => {
      const n = stock === Infinity ? '&infin;' : String(stock);
      return `<button type="button" class="lh-w${weapon.id === s.selected ? ' on' : ''}" data-weapon="${esc(weapon.id)}" title="${esc(weapon.name)}"><kbd>${i + 1}</kbd><em>${n}</em>${iconSvg(weapon.id)}<span>${esc(weapon.name)}</span></button>`;
    })
    .join('');
}

const crosshair = (blocked: boolean): string =>
  `<div class="lh-cross${blocked ? ' blocked' : ''}" aria-hidden="true"></div>`;

/** Why the shot will not leave; it jolts after a refused click. */
const blockedNote = (refused: boolean): string =>
  `<p class="lh-blocked${refused ? ' refused' : ''}" role="status"><b>Blocked</b>: aim higher or move</p>`;

/** Where the last shot's power was, to correct from. */
const tickHtml = (last: number | undefined): string =>
  last === undefined ? '' : `<b class="lh-last" style="left:${Math.round(last * 100)}%"></b>`;

function angleSvg(angle: number): string {
  const x = 12 + Math.cos(angle) * 16;
  const y = 24 - Math.sin(angle) * 16;
  return `<svg viewBox="0 0 34 44"><path d="M12 6a18 18 0 0 1 0 36" fill="none" stroke="#fff6e4" stroke-opacity=".3" stroke-width="2"/><path d="M12 24L${x.toFixed(1)} ${y.toFixed(1)}" stroke="#ffd166" stroke-width="4" stroke-linecap="round"/><circle cx="12" cy="24" r="3.5" fill="#fff6e4"/></svg>`;
}

/** The essentials only, so the row fits at 1280x720 (weapon numbers are on the cards). */
const KEYS = [
  ['WASD', 'crawl'],
  ['Space', 'jump'],
  ['Right-click', 'aim'],
  ['Wheel', 'power'],
  ['Click', 'fire'],
  ['Tab', 'research'],
  ['Esc', 'menu'],
];

/** Keys that need a weapon. */
const ARMED = new Set(['aim', 'power', 'fire']);

const keysHtml = (research: boolean, armed: boolean): string =>
  [...KEYS, ...(armed ? [] : [['X', 'end turn']])]
    .filter(([, v]) => (research || v !== 'research') && (armed || !ARMED.has(v ?? '')))
    .map(([k, v]) => `<span><kbd>${k}</kbd>${v}</span>`)
    .join('');

/** The control HUD markup. */
export function hudMarkup(s: HudState): string {
  const time = s.seconds === null ? '' : `<b class="lh-time">${s.seconds}</b>`;
  const status = `<div class="lh-status" style="--tc:${s.colour}">${esc(s.status)}${time}</div>`;
  if (!s.mine) return status;
  const chosen = s.weapons.find((w) => w.weapon.id === s.selected)?.weapon;
  const power = Math.round((s.power ?? s.level ?? 0) * 100);
  // Some trials are pure movement: no power bar, weapons or aim to show.
  if (s.weapons.length === 0)
    return `${status}<p class="lh-unarmed">No weapons this time: it is all crawling and hopping.</p><div class="lh-weapons"></div><div class="lh-keys">${keysHtml(false, false)}</div>`;
  const nudge = s.picks?.length
    ? `<div class="lh-nudge"><b>\u2697 Nothing researching</b>${s.picks.map((p) => `<button type="button" data-pick="${esc(p.id)}">${esc(p.name)}</button>`).join('')}<small>or press Tab</small></div>`
    : '';
  const label =
    s.power === null
      ? `${s.aiming ? 'Click' : 'Right-click to aim, then click'} to ${fireLabel(chosen).toLowerCase()} &mdash; ${esc(chosen?.name ?? '')} at ${power}%`
      : `${power}%`;
  return `${nudge}${status}<div class="lh-row"><div class="lh-angle">${angleSvg(s.angle)}<span>${Math.round((s.angle * 180) / Math.PI)}&deg;</span></div>
    <div class="lh-mid">${s.aiming ? crosshair(s.blocked === true) : ''}${s.blocked ? blockedNote(s.refused === true) : ''}<div class="lh-power"><i style="width:${power}%"></i>${tickHtml(s.lastPower)}<span>${label}</span></div>
    <div class="lh-weapons">${weaponsHtml(s)}</div></div></div><div class="lh-keys">${keysHtml(s.research !== false, true)}</div>`;
}
