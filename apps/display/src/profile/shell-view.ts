import { hatArtSvg, HAT_CHOICES } from '@snails/render';
import { ACHIEVEMENTS } from './achievements';
import { HAT_RULES, hatHint, hatOpen } from './hat-locks';
import { medalSvg } from './icons';
import { favouriteWeapon, type Profile } from './model';

/** The lifetime numbers as labelled tiles. */
function statsHtml(p: Profile, weaponName: (id: string) => string): string {
  const s = p.stats;
  const fav = favouriteWeapon(s);
  const tiles: [string, string][] = [
    [String(s.matches), 'matches'],
    [String(s.wins), 'wins'],
    [String(Math.round(s.damage)), 'damage'],
    [String(s.kills), 'snails retired'],
    [String(s.drownings), 'drownings'],
    [`${Math.round(s.longestShot)} m`, 'longest shot'],
    [fav ? weaponName(fav) : 'none yet', 'favourite'],
  ];
  return `<div class="pf-stats">${tiles.map(([v, k]) => `<div><b>${v}</b><span>${k}</span></div>`).join('')}</div>`;
}

/** The Trophy shell: stats, achievements and hats. */
export function shellHtml(p: Profile, stars: number, weaponName: (id: string) => string): string {
  const medals = ACHIEVEMENTS.map((a) => {
    const got = p.unlocked.includes(a.id);
    return `<div class="pf-a${got ? '' : ' locked'}">${medalSvg(a.id)}<div><b>${a.name}</b>${a.blurb}</div></div>`;
  }).join('');
  const hats = HAT_CHOICES.flatMap((h) => (h.id ? [h] : []))
    .map((h) => {
      const id = h.id as string;
      const open = hatOpen(id, p.unlocked, stars);
      const state = !open ? ' locked' : id in HAT_RULES ? ' earned' : '';
      return `<div class="pf-hat${state}">${hatArtSvg(id)}<div><b>${h.name}</b><br>${open ? (id in HAT_RULES ? 'Earned' : 'Free') : hatHint(id)}</div></div>`;
    })
    .join('');
  const have = p.unlocked.length;
  return `${statsHtml(p, weaponName)}<h3 class="pf-h">Achievements ${have}/${ACHIEVEMENTS.length}</h3><div class="pf-list">${medals}</div>
    <h3 class="pf-h">Hats (guests on phones can always wear any of them)</h3><div class="pf-hats">${hats}</div>`;
}
