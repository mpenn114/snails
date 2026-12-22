import { teamGlyphForColour } from '@snails/render';
import type { HudModel } from '../match/hud-model';
import { safeColour } from './text';
import { unwrapDegrees, windLevel, windScreenDegrees } from './wind';

const ARROW =
  '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 3l12 15h-7v18H15V18H8z" ' +
  'fill="#bff3ff" stroke="#2b2438" stroke-width="3" stroke-linejoin="round"/></svg>';

const TEMPLATE = `<div class="round plate"><small>ROUND</small><b></b></div>
<div class="next plate" hidden><small>NEXT UP</small><b></b></div>
<div class="dial"><div class="ring"><svg viewBox="0 0 100 100"><circle class="track" cx="50" cy="50" r="44"/>
<circle class="left" cx="50" cy="50" r="44" pathLength="100"/></svg><div class="sec display"></div></div>
<div class="who plate"></div></div>
<div class="wind plate"><div class="compass">${ARROW}</div><div><small>WIND</small><b></b><div class="bars"><i></i><i></i><i></i><i></i></div></div></div>`;

/** Below this many seconds the dial turns red and pulses. */
export const URGENT_SECONDS = 5;

/** Round counter, turn timer dial and camera-relative wind gauge. */
export function mountTopBar(root: HTMLElement): {
  update: (m: HudModel) => void;
  /** Call every frame with the camera's forward vector. */
  aimWind: (forward: { x: number; z: number }) => void;
} {
  const wrap = document.createElement('div');
  wrap.innerHTML = TEMPLATE;
  root.append(...wrap.children);
  const q = <T extends Element>(s: string): T => root.querySelector(s) as unknown as T;
  const round = q<HTMLElement>('.round b');
  const dial = q<HTMLElement>('.dial');
  const next = q<HTMLElement>('.next');
  const nextName = q<HTMLElement>('.next b');
  const sec = q<HTMLElement>('.dial .sec');
  const ring = q<SVGCircleElement>('.dial .left');
  const who = q<HTMLElement>('.dial .who');
  const arrow = q<SVGElement>('.wind .compass svg');
  const label = q<HTMLElement>('.wind b');
  let direction = 0;
  let angle = 0;
  let longest = 1;
  let turnKey = '';
  return {
    update: (m) => {
      round.textContent = String(m.round);
      next.hidden = !m.next;
      if (m.next) {
        next.style.setProperty('--tc', safeColour(m.next.colour));
        const label = `${teamGlyphForColour(m.next.colour)} ${m.next.name}`;
        if (nextName.textContent !== label) nextName.textContent = label;
      }
      const key = `${m.turnSnailId}:${m.round}`;
      if (key !== turnKey) longest = 1;
      turnKey = key;
      longest = Math.max(longest, m.turnSeconds, m.timerSeconds);
      dial.hidden = !m.turnTeam;
      sec.textContent = String(m.timerSeconds);
      dial.classList.toggle('urgent', m.timerSeconds > 0 && m.timerSeconds <= URGENT_SECONDS);
      ring.style.strokeDashoffset = String(100 - (100 * m.timerSeconds) / longest);
      dial.style.setProperty('--tc', safeColour(m.turnColour));
      const name = `${teamGlyphForColour(m.turnColour)} ${m.turnSnail ?? m.turnTeam ?? ''}`;
      if (who.textContent !== name) who.textContent = name;
      direction = m.wind.direction;
      const level = windLevel(m.wind.strength);
      label.textContent =
        level.bars === 0 ? level.word : `${level.word} ${m.wind.strength.toFixed(1)}`;
      root.querySelectorAll('.wind .bars i').forEach((el, i) => {
        el.classList.toggle('on', i < level.bars);
      });
      arrow.style.opacity = level.bars === 0 ? '0.25' : '1';
    },
    aimWind: (forward) => {
      const turned = unwrapDegrees(angle, windScreenDegrees(direction, forward));
      if (Math.abs(turned - angle) < 2) return;
      angle = turned;
      arrow.style.transform = `rotate(${angle.toFixed(1)}deg)`;
    },
  };
}
