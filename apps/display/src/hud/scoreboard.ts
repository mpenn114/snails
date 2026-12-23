import { technologies } from '@snails/content-base';
import { iconSvg, teamGlyphForColour } from '@snails/render';
import type { TeamBar } from '../match/hud-model';
import { esc, safeColour } from './text';

/** Text for the right-hand slot of the pip row: hill score or research progress. */
export function extraHtml(b: TeamBar): string {
  if (b.score !== null)
    return `<span class="extra">HILL <b class="score">${b.score}/${b.target ?? ''}</b></span>`;
  return b.techs ? `<span class="extra">\u2605 ${b.techs}</span>` : '';
}

/** One pip per snail, dead ones hollow. */
export function pipsHtml(b: TeamBar): string {
  let out = '';
  for (let i = 0; i < b.total; i++) out += `<i class="${i < b.alive ? '' : 'dead'}"></i>`;
  return out + extraHtml(b);
}

const techNames = new Map(technologies.map((t) => [t.id, t.name]));

/** What the team is researching, as a small cell under its score; empty when idle. */
export function researchHtml(b: TeamBar): string {
  const now = b.current;
  if (!now) return '';
  const turns = `${now.turnsLeft} turn${now.turnsLeft === 1 ? '' : 's'}`;
  return (
    `${iconSvg(now.techId)}<span class="tech">${esc(techNames.get(now.techId) ?? now.techId)}</span>` +
    `<b>${turns}</b>`
  );
}

/** Static shell of a team card. */
export function cardHtml(b: TeamBar): string {
  const glyph = teamGlyphForColour(b.colour) || '\u25cf';
  return (
    `<div class="badge">${glyph}</div><div class="body"><div class="row">` +
    `<span class="name">${esc(b.name)}</span><span class="hp">${Math.round(b.health)}</span></div>` +
    `<div class="hbar"><i class="ghost"></i><i class="fill"></i></div><div class="pips">${pipsHtml(b)}</div>` +
    `<div class="research">${researchHtml(b)}</div></div>`
  );
}

const DARK_TEAMS = new Set(['#1a46c8', '#660044']);

interface Card {
  el: HTMLElement;
  health: number;
  pips: string;
  research: string;
}

/** Keyed team cards: kept in the DOM so health drains animate. */
export function mountScoreboard(root: HTMLElement): { update: (bars: readonly TeamBar[]) => void } {
  const board = document.createElement('div');
  board.className = 'board';
  root.appendChild(board);
  const cards = new Map<string, Card>();
  const create = (b: TeamBar): Card => {
    const el = document.createElement('div');
    el.className = 'card plate';
    el.style.setProperty('--tc', safeColour(b.colour));
    // Dark shell colours need a pale glyph on its badge.
    if (DARK_TEAMS.has(b.colour.toLowerCase())) el.style.setProperty('--tg', 'var(--snl-paper)');
    el.innerHTML = cardHtml(b);
    board.appendChild(el);
    return { el, health: b.health, pips: pipsHtml(b), research: researchHtml(b) };
  };
  const paint = (c: Card, b: TeamBar): void => {
    const q = <T extends Element>(s: string): T => c.el.querySelector(s) as unknown as T;
    const width = `${(b.fraction * 100).toFixed(1)}%`;
    q<HTMLElement>('.fill').style.width = width;
    q<HTMLElement>('.ghost').style.width = width;
    q<HTMLElement>('.hp').textContent = String(Math.round(b.health));
    const pips = pipsHtml(b);
    if (pips !== c.pips) q<HTMLElement>('.pips').innerHTML = c.pips = pips;
    const research = researchHtml(b);
    if (research !== c.research) q<HTMLElement>('.research').innerHTML = c.research = research;
    c.el.classList.toggle('active', b.active);
    c.el.classList.toggle('out', b.alive === 0);
    if (b.health < c.health) {
      c.el.classList.remove('hurt');
      void c.el.offsetWidth;
      c.el.classList.add('hurt');
    }
    c.health = b.health;
  };
  return {
    update: (bars) => {
      for (const [id, c] of cards) {
        if (bars.some((b) => b.teamId === id)) continue;
        c.el.remove();
        cards.delete(id);
      }
      for (const b of bars) {
        let c = cards.get(b.teamId);
        if (!c) cards.set(b.teamId, (c = create(b)));
        paint(c, b);
      }
    },
  };
}
