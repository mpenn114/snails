import { C, INK, ball, circle, line, path, spark } from './parts.js';

const head = (fill: string): string => ball(24, 25, 18, fill);
const dot = (x: number, y: number): string => circle(x, y, 2.6, INK, 0);

/** The waiting players' reactions, keyed by emote id. */
export const EMOTE_ICONS: Readonly<Record<string, string>> = {
  laugh:
    head(C.gold) +
    line('M12 21l5-4 5 4M26 21l5-4 5 4', INK, 3) +
    path('M13 27h22c-1 8-6 11-11 11s-10-3-11-11Z', INK) +
    path('M18 35c3-3 9-3 12 0-3 3-9 3-12 0Z', C.red, 0),
  gasp:
    head(C.gold) +
    circle(16, 20, 4.5, C.white, 2) +
    circle(32, 20, 4.5, C.white, 2) +
    dot(16, 20) +
    dot(32, 20) +
    circle(24, 33, 6, INK, 0),
  taunt:
    head(C.gold) +
    dot(17, 21) +
    line('M27 21h9', INK, 3) +
    line('M14 30q10 7 20 0', INK, 3) +
    path('M21 33h9v4c0 7-9 7-9 0Z', C.pink),
  love:
    head(C.gold) +
    path('M16 27l-7-7c-2-6 5-8 7-3 2-5 9-3 7 3Z', C.red, 2) +
    path('M32 27l-7-7c-2-6 5-8 7-3 2-5 9-3 7 3Z', C.red, 2) +
    line('M16 32q8 7 16 0', INK, 3),
  cry:
    head(C.blue) +
    line('M12 20h10M26 20h10', INK, 3) +
    path('M13 23c-6 9-4 15 0 15s5-7 0-15Z', C.cyan, 2) +
    path('M35 23c-6 9-4 15 0 15s5-7 0-15Z', C.cyan, 2) +
    line('M19 34q5-5 10 0', INK, 3),
  applause:
    path(
      'M7 30l8-19c3-3 6-1 5 3l-3 9 8-13c4-2 6 1 4 5l-6 11 9-9c4-1 4 3 2 5L22 38c-6 6-14 3-15-8Z',
      C.gold,
    ) +
    spark(38, 10, 6, C.pink) +
    spark(41, 28, 4.5, C.cyan) +
    spark(29, 6, 3.5, C.white),
  sleepy:
    head(C.purple) +
    line('M11 22q5 4 10 0M27 22q5 4 10 0', INK, 3) +
    circle(24, 33, 4, INK, 0) +
    line('M33 3h9l-9 9h9', C.white, 3),
  salty:
    head(C.stone) +
    line('M11 15l11 5M37 15l-11 5', INK, 3.5) +
    dot(17, 23) +
    dot(31, 23) +
    line('M16 35q8-7 16 0', INK, 3) +
    path('M37 2l8 6-7 9-7-6Z', C.white, 2) +
    line('M38 7l1 1M41 9l1 1', INK, 2),
};
