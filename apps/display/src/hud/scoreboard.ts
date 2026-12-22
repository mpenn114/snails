import { teamGlyphForColour } from '@snails/render';
import type { TeamBar } from '../match/hud-model';
import { esc, safeColour } from './text';

/** Text for the right-hand slot of the pip row: hill score or research progress. */
export function extraHtml(b: TeamBar): string {
  if (b.score !== null)
    return `<span class="extra">HILL <b class="score">${b.score}/${b.target ?? ''}</b></span>`;
  if (b.idle)
    return `<span class="extra busy idle" title="Nothing being researched">\u2697 research!</span>`;
  if (!b.techs && !b.researching) return '';
  const tech = `\u2605 ${b.techs}${b.researching ? ' \u2022 researching' : ''}`;
  return `<span class="extra${b.researching ? ' busy' : ''}">${tech}</span>`;
}

/** One pip per snail, dead ones hollow. */
export function pipsHtml(b: TeamBar): string {
  let out = '';
  for (let i = 0; i < b.total; i++) out += `<i class="${i < b.alive ? '' : 'dead'}"></i>`;
  return out + extraHtml(b);
}

/** Static shell of a team card. */
export function cardHtml(b: TeamBar): string {
  const glyph = teamGlyphForColour(b.colour) || '\u25cf';
  return (
    `<div class="badge">${glyph}</div><div class="body"><div class="row">` +
    `<span class="name">${esc(b.name)}</span><span class="hp">${Math.round(b.health)}</span></div>` +
    `<div class="hbar"><i class="ghost"></i><i class="fill"></i></div><div class="pips">${pipsHtml(b)}</div></div>`
  );
}

interface Card {
  el: HTMLElement;
  health: number;
  pips: string;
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
    el.innerHTML = cardHtml(b);
    board.appendChild(el);
    return { el, health: b.health, pips: pipsHtml(b) };
  };
  const paint = (c: Card, b: TeamBar): void => {
    const q = <T extends Element>(s: string): T => c.el.querySelector(s) as unknown as T;
    const width = `${(b.fraction * 100).toFixed(1)}%`;
    q<HTMLElement>('.fill').style.width = width;
    q<HTMLElement>('.ghost').style.width = width;
    q<HTMLElement>('.hp').textContent = String(Math.round(b.health));
    const pips = pipsHtml(b);
    if (pips !== c.pips) q<HTMLElement>('.pips').innerHTML = c.pips = pips;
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
