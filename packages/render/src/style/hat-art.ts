/** Flat illustrations of the hats for the pickers, and the hat lookup built from a match roster. */
import { HAT_IDS, HAT_NAMES, isHatId, type HatId } from '../snail/hats/index.js';

const INK = '#2b2438';
const s = (d: string, fill: string): string =>
  `<path d="${d}" fill="${fill}" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>`;
const c = (x: number, y: number, r: number, fill: string): string =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${INK}" stroke-width="2.4"/>`;

const ART: Readonly<Record<HatId, string>> = {
  tophat:
    s('M14 34V11q10-4 20 0v23z', '#3a3350') +
    s('M15 27h18v6H15z', '#ff5a5a') +
    s('M5 35q19 8 38 0q-4 8-19 8T5 35z', '#3a3350'),
  party:
    s('M24 5L37 40H11z', '#4fc3f7') +
    s('M19 19l14 10M15 30l12 9', 'none') +
    c(24, 6, 4.5, '#ffd166'),
  crown: s('M8 37L6 13l11 10l7-14l7 14l11-10l-2 24z', '#ffd166') + c(24, 30, 3.5, '#ff5a5a'),
  viking:
    s('M11 33q-9-4-6-18q4 9 12 11z', '#fff3d6') +
    s('M37 33q9-4 6-18q-4 9-12 11z', '#fff3d6') +
    s('M11 38q0-22 13-22t13 22z', '#9aa7b5') +
    s('M11 33h26v6H11z', '#c98a3c'),
  pirate:
    s('M4 34q6-2 8-12q12-14 24 0q2 10 8 12q-20 9-40 0z', '#3a3350') + c(24, 25, 4.5, '#fff6e4'),
  chef:
    s('M13 40V27q-10-3-6-12t12-4q5-8 12 0q12-4 12 6t-8 10v13z', '#fffdf6') + s('M13 33h22', 'none'),
  beanie:
    s('M9 37q0-25 15-25t15 25z', '#ff7a45') +
    s('M8 32h32v9H8z', '#ffd166') +
    c(24, 11, 5, '#fffdf6'),
  flower:
    c(24, 11, 7.5, '#fffdf6') +
    c(36, 20, 7.5, '#fffdf6') +
    c(32, 34, 7.5, '#fffdf6') +
    c(16, 34, 7.5, '#fffdf6') +
    c(12, 20, 7.5, '#fffdf6') +
    c(24, 24, 7.5, '#ffd166'),
  propeller:
    s('M9 39q0-21 15-21t15 21z', '#58c472') +
    s('M24 18v-7', 'none') +
    s('M24 10q-14-7-17 0q5 6 17 0q14-7 17 0q-5 6-17 0z', '#ff5a5a'),
  wizard:
    s('M25 4q-4 16 12 35H11Q21 24 25 4z', '#8a63d2') +
    s('M4 39q20 7 40 0q-2 7-20 7T4 39z', '#6f4bb8') +
    c(23, 27, 3, '#ffd166'),
  cowboy:
    s('M14 32q-1-22 10-18q11-4 10 18z', '#c98a3c') +
    s('M3 28q8 9 21 9t21-9q-1 16-21 16T3 28z', '#b5742c'),
  headphones:
    s('M9 30C7 4 41 4 39 30', 'none') +
    s('M6 27h9v15H9q-3 0-3-4z', '#ff5a9a') +
    s('M42 27h-9v15h6q3 0 3-4z', '#ff5a9a'),
  cone:
    s('M21 6h6l9 31H12z', '#ff8a3d') +
    s('M18 18h12l2 8H16z', '#fffdf6') +
    s('M6 37h36v6H6z', '#ff8a3d'),
  graduation:
    s('M14 25v12q10 8 20 0V25z', '#3a3350') +
    s('M3 20L24 10l21 10l-21 10z', '#4a4266') +
    s('M38 23v13', 'none') +
    c(38, 38, 3.5, '#ffd166'),
  halo: '<ellipse cx="24" cy="20" rx="18" ry="8" fill="none" stroke="#ffd166" stroke-width="7"/><ellipse cx="24" cy="20" rx="18" ry="8" fill="none" stroke="#fff6c8" stroke-width="2"/>',
  acorn:
    s('M7 31q1-19 17-19t17 19q-17 9-34 0z', '#a9713a') +
    s('M24 12q0-6 6-7', 'none') +
    s('M13 23l8 10M22 16l13 14M17 33l-6-7', 'none'),
};

const DICE =
  s('M10 12q0-3 3-3h22q3 0 3 3v24q0 3-3 3H13q-3 0-3-3z', '#fffdf6') +
  c(17, 16, 2, INK) +
  c(31, 32, 2, INK) +
  c(24, 24, 2, INK);

/** SVG of a hat for a picker; null (or an unknown id) shows the "surprise me" die. */
export function hatArtSvg(id: string | null | undefined): string {
  const body = isHatId(id) ? ART[id] : DICE;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" aria-hidden="true">${body}</svg>`;
}

/** Picker entries: "surprise me" first, then every hat. */
export const HAT_CHOICES: readonly { id: HatId | null; name: string }[] = [
  { id: null, name: 'Surprise me' },
  ...HAT_IDS.map((id) => ({ id, name: HAT_NAMES[id] })),
];

/** The snail-id to hat lookup of a `matchStarted` roster; snails of teams without one get null. */
export function teamHatLookup(
  teams: readonly { hat?: string | undefined; snails: readonly { id: string }[] }[],
): (snailId: string) => HatId | null {
  const by = new Map<string, HatId>();
  for (const t of teams) {
    if (!isHatId(t.hat)) continue;
    for (const snail of t.snails) by.set(snail.id, t.hat);
  }
  return (id) => by.get(id) ?? null;
}
