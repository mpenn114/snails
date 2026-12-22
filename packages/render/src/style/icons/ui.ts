/**
 * UI action icons (48x48). Drawn in `currentColor` with a translucent second tone so they take
 * the colour of the button they sit on.
 */
const tone = (d: string): string => `<path d="${d}" fill="currentColor" fill-opacity=".38"/>`;
const solid = (d: string): string =>
  `<path d="${d}" fill="currentColor" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`;
const stroke = (d: string, w = 4.5): string =>
  `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const dot = (cx: number, cy: number, r: number, o = 1): string =>
  `<circle cx="${cx}" cy="${cy}" r="${r}" fill="currentColor" fill-opacity="${o}"/>`;

/** Icon bodies of the UI actions, keyed by action name. */
export const UI_ICONS: Readonly<Record<string, string>> = {
  jump: solid('M24 4l14 16h-8v13H18V20h-8Z') + tone('M10 38h28v5H10Z'),
  backflip: stroke('M34 38C46 24 36 8 22 9S6 24 12 33') + solid('M5 27l8 10 7-11Z'),
  aim:
    dot(24, 24, 15, 0.3) +
    stroke('M24 9a15 15 0 1 0 0 30 15 15 0 0 0 0-30Z', 3.5) +
    stroke('M24 2v11M24 35v11M2 24h11M35 24h11', 3.5) +
    dot(24, 24, 3.5),
  fire:
    solid(
      'M25 3c2 10 14 13 14 26 0 10-7 16-15 16S9 39 9 30c0-7 4-10 7-15 1 5 3 7 5 7-1-7 0-12 4-19Z',
    ) + `<path d="M24 26c6 5 8 8 8 12s-4 6-8 6-8-2-8-6 5-7 8-12Z" fill="#fff" fill-opacity=".75"/>`,
  retreat:
    tone('M5 39c0-16 9-28 21-28s18 11 18 28Z') +
    stroke('M5 39c0-16 9-28 21-28s18 11 18 28ZM24 25c5 0 7 5 4 8s-10 1-9-5 8-9 13-6', 3.5),
  camera:
    tone('M5 15h38v27H5Z') +
    stroke('M5 15h9l4-6h12l4 6h9v27H5Z', 3.5) +
    stroke('M24 20a8 8 0 1 0 0 16 8 8 0 0 0 0-16Z', 3.5),
  settings: solid(
    'M20 3h8l1.5 7 4 2 6.5-3 5 8-5.5 4.5v5L45 31l-5 8-6.5-3-4 2-1.5 7h-8l-1.5-7-4-2-6.5 3-5-8 5.5-4.5v-5L3 17l5-8 6.5 3 4-2Zm4 13a8 8 0 1 0 .1 0Z',
  ).replace('fill="currentColor"', 'fill="currentColor" fill-rule="evenodd"'),
  research:
    tone('M13 33h22l5 8c1 2 0 4-3 4H11c-3 0-4-2-3-4Z') +
    stroke('M17 4h14M20 5v14L8 40c-1 3 0 5 3 5h26c3 0 4-2 3-5L28 19V5', 3.5) +
    dot(21, 37, 3) +
    dot(29, 31, 2),
  wind: stroke('M4 17h24c8 0 8-12 1-11M4 26h34c9 0 8 13 0 12M4 35h17', 4),
  health:
    solid(
      'M24 43C10 33 4 26 4 17 4 10 9 6 15 6c4 0 7 2 9 6 2-4 5-6 9-6 6 0 11 4 11 11 0 9-6 16-20 26Z',
    ) +
    `<path d="M10 17c0-4 3-6 6-6" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="3" stroke-linecap="round"/>`,
  calcium:
    solid('M24 3l17 11-4 22-13 9-13-9L7 14Z').replace(
      'fill="currentColor"',
      'fill="currentColor" fill-opacity=".45"',
    ) + stroke('M7 14l17 8 17-8M24 22v23', 3),
  timer:
    tone('M24 9a18 18 0 1 0 .1 0Z') + stroke('M24 10a17 17 0 1 0 .1 0ZM24 16v11l8 5M18 3h12', 4),
  crate: tone('M6 10h36v31H6Z') + stroke('M6 10h36v31H6ZM6 18h36M6 33h36M13 18l22 15', 3.5),
  'end-turn': solid('M7 8l20 16L7 40Z') + solid('M32 8h8v32h-8Z'),
  close: stroke('M11 11l26 26M37 11L11 37', 6),
  back: stroke('M29 9L14 24l15 15', 6),
  info: tone('M24 4a20 20 0 1 0 .1 0Z') + stroke('M24 22v13', 5.5) + dot(24, 13, 3.6),
  check: stroke('M8 25l11 12 21-25', 7),
  lock:
    stroke('M14 22v-7a10 10 0 0 1 20 0v7', 5) +
    solid('M9 22h30v22H9Z') +
    `<circle cx="24" cy="32" r="3.5" fill="#000" fill-opacity=".55"/>`,
  sound: solid('M5 17h8L25 7v34L13 31H5Z') + stroke('M31 17c4 4 4 10 0 14M36 10c9 8 9 20 0 28', 4),
  'sound-off': solid('M5 17h8L25 7v34L13 31H5Z') + stroke('M31 18l13 12M44 18L31 30', 4.5),
  help:
    tone('M24 4a20 20 0 1 0 .1 0Z') +
    stroke('M17 18c0-9 14-10 14-1 0 6-7 6-7 12', 5) +
    dot(24, 37, 3.6),
  home: solid('M5 23L24 6l19 17h-6v19H29V30H19v12h-8V23Z'),
  trophy:
    solid('M13 6h22v12c0 8-5 13-11 13s-11-5-11-13Z') +
    stroke('M13 10H5c0 9 4 12 9 12M35 10h8c0 9-4 12-9 12M24 31v9M15 43h18', 4),
  battery:
    tone('M8 14h28v20H8Z') +
    stroke('M5 13h33v22H5ZM43 20v8', 4) +
    solid('M24 16l-9 10h7l-3 7 10-11h-7Z'),
  'text-size': stroke('M4 39L14 10l10 29M8 29h12', 4.5) + stroke('M27 39l7-19 9 19M30 32h9', 3.5),
  move: stroke('M24 5v38M5 24h38M17 12l7-7 7 7M17 36l7 7 7-7M12 17l-7 7 7 7M36 17l7 7-7 7', 3.5),
};
