import { iconSvg } from '@snails/render';
import type { WeaponLike } from '../../../controller/src/controls/weapon-list';
import { fireLabel } from '../../../controller/src/controls/weapon-list';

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

function angleSvg(angle: number): string {
  const x = 12 + Math.cos(angle) * 16;
  const y = 24 - Math.sin(angle) * 16;
  return `<svg viewBox="0 0 34 44"><path d="M12 6a18 18 0 0 1 0 36" fill="none" stroke="#fff6e4" stroke-opacity=".3" stroke-width="2"/><path d="M12 24L${x.toFixed(1)} ${y.toFixed(1)}" stroke="#ffd166" stroke-width="4" stroke-linecap="round"/><circle cx="12" cy="24" r="3.5" fill="#fff6e4"/></svg>`;
}

const KEYS = [
  ['WASD', 'crawl'],
  ['Drag', 'aim'],
  ['Hold click / F', 'charge'],
  ['1-9 / wheel', 'weapon'],
  ['Space', 'jump'],
  ['Tab', 'research'],
  ['Esc', 'menu'],
];

const keysHtml = KEYS.map(([k, v]) => `<span><kbd>${k}</kbd>${v}</span>`).join('');

/** The control HUD markup. */
export function hudMarkup(s: HudState): string {
  const time = s.seconds === null ? '' : `<b class="lh-time">${s.seconds}</b>`;
  const status = `<div class="lh-status" style="--tc:${s.colour}">${esc(s.status)}${time}</div>`;
  if (!s.mine) return status;
  const chosen = s.weapons.find((w) => w.weapon.id === s.selected)?.weapon;
  const power = Math.round((s.power ?? 0) * 100);
  const label =
    s.power === null
      ? `Hold to ${fireLabel(chosen).toLowerCase()} &mdash; ${esc(chosen?.name ?? '')}`
      : `${power}%`;
  return `${status}<div class="lh-row"><div class="lh-angle">${angleSvg(s.angle)}<span>${Math.round((s.angle * 180) / Math.PI)}&deg;</span></div>
    <div class="lh-mid"><div class="lh-power"><i style="width:${power}%"></i><span>${label}</span></div>
    <div class="lh-weapons">${weaponsHtml(s)}</div></div></div><div class="lh-keys">${keysHtml}</div>`;
}
