import { iconSvg } from '@snails/render';
import { weaponInfo } from './weapon-info';
import { WEAPON_TABS, weaponStats, weaponTab } from './weapon-stats';
import type { WeaponTab } from './weapon-stats';
import type { WeaponLike, WeaponTile } from '@snails/protocol';

/** Markup of the (closed) arsenal sheet. */
export const SHEET_HTML = `<div class="ctl-sheet" role="dialog" aria-label="Weapons"><div class="ctl-panel">
  <div class="ctl-sheet-head"><h2>Arsenal</h2>
    <div class="ctl-tabs" role="tablist">${WEAPON_TABS.map(
      (t) =>
        `<button type="button" role="tab" data-tab="${t.id}" aria-selected="${t.id === 'all'}">${t.label}</button>`,
    ).join('')}</div>
    <button type="button" class="ctl-close" aria-label="Close weapons">${iconSvg('ui:close')}</button></div>
  <div class="ctl-grid"></div></div></div>`;

/** Wires the tabs, close button and tap-outside of the sheet. */
export function wireSheet(sheet: HTMLElement): void {
  const show = (tab: WeaponTab): void => {
    sheet.dataset.tab = tab;
    for (const b of sheet.querySelectorAll<HTMLElement>('[data-tab][role=tab]')) {
      b.setAttribute('aria-selected', String(b.dataset.tab === tab));
    }
    for (const t of sheet.querySelectorAll<HTMLElement>('.ctl-tile')) {
      t.hidden = tab !== 'all' && t.dataset.group !== tab;
    }
  };
  sheet.addEventListener('click', (e) => {
    const target = e.target as HTMLElement;
    const tab = target.closest<HTMLElement>('[role=tab]')?.dataset.tab as WeaponTab | undefined;
    if (tab) return show(tab);
    if (target === sheet || target.closest('.ctl-close')) sheet.classList.remove('open');
  });
}

const bar = (name: string, value: number, max: number, colour: string, label: string): string =>
  `<span>${name}</span><i><b style="width:${Math.min(100, Math.round((value / max) * 100))}%;background:${colour}"></b></i><em>${label}</em>`;

/** Stat bars; damage and area are left out for weapons that have none. */
function bars(w: WeaponLike): string {
  const s = weaponStats(w);
  const times = s.perTurn ? '/turn' : s.hits > 1 ? `×${s.hits}` : '';
  const wind = s.wind === 0 ? 'none' : s.wind < 0.5 ? 'low' : s.wind < 0.8 ? 'mid' : 'high';
  const damage = s.damage > 0 ? bar('Damage', s.damage, 45, '#ff6a55', `${s.damage}${times}`) : '';
  const area = s.radius > 0 ? bar('Area', s.radius, 5, '#ffc53d', `${s.radius}m`) : '';
  return `<span class="ctl-bars">${damage}${area}${bar('Wind', s.wind, 1, '#9ae4ee', wind)}</span>`;
}

function card(t: WeaponTile, w: WeaponLike, unlock: string): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = `ctl-tile${t.selected ? ' sel' : ''}`;
  b.disabled = t.disabled;
  b.dataset.group = weaponTab(w.category);
  b.title = weaponInfo(w, () => unlock).lines.join('\n');
  if (t.block) b.dataset.block = t.block;
  b.innerHTML = `<span class="ctl-art">${iconSvg(t.id)}</span><span class="ctl-ammo"></span>
    <span class="ctl-name"></span><span class="ctl-blurb"></span>${bars(w)}`;
  const set = (sel: string, text: string): void => {
    (b.querySelector(sel) as HTMLElement).textContent = text;
  };
  set('.ctl-ammo', t.block === 'locked' ? '—' : t.ammoLabel);
  set('.ctl-name', t.name);
  set('.ctl-blurb', w.description ?? '');
  if (t.block === 'locked') {
    const note = document.createElement('span');
    note.className = 'ctl-unlock';
    note.innerHTML = `${iconSvg('ui:lock')}<span></span>`;
    (note.lastElementChild as HTMLElement).textContent = `Research ${unlock}`;
    b.append(note);
  } else if (t.block === 'empty') {
    set('.ctl-blurb', 'Out of ammo');
  }
  b.setAttribute('aria-pressed', String(t.selected));
  return b;
}

/** Rebuilds the cards of the sheet, keeping the chosen tab. */
export function renderCards(
  sheet: HTMLElement,
  tiles: readonly WeaponTile[],
  weapons: readonly WeaponLike[],
  unlockName: (t: WeaponTile) => string,
  pick: (id: string) => void,
): void {
  const grid = sheet.querySelector('.ctl-grid') as HTMLElement;
  const tab = sheet.dataset.tab ?? 'all';
  const key = JSON.stringify(tiles.map((t) => [t, unlockName(t)]));
  if (grid.dataset.key === key) return;
  grid.dataset.key = key;
  const cards = tiles.flatMap((t) => {
    const w = weapons.find((x) => x.id === t.id);
    if (!w) return [];
    const b = card(t, w, unlockName(t));
    b.hidden = tab !== 'all' && b.dataset.group !== tab;
    b.addEventListener('click', () => pick(t.id));
    return [b];
  });
  grid.replaceChildren(...cards);
}
