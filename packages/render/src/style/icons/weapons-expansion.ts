import { C, INK, ball, circle, drop, line, path, shade, shine, spark } from './parts.js';

const EGG = 'M24 6c9 0 15 14 15 22s-6 15-15 15S9 36 9 28 15 6 24 6Z';

/** Icon bodies of the expansion weapons, keyed by weapon id without the pack prefix. */
export const EXPANSION_ICONS: Readonly<Record<string, string>> = {
  'lettuce-wall':
    path('M5 42V20q5-7 10 0q4-10 10-2q5-9 10 0q5-5 8 2v22Z', C.green) +
    shade('M33 20q5-5 10 0v22h-10Z') +
    line('M13 41V26M24 41V22M35 41V26', C.leaf, 2.5) +
    line('M3 43h42', INK, 3) +
    shine('M9 33V23'),
  'dew-whirl':
    circle(24, 24, 18, C.cyan) +
    line('M24 24c4 0 4-7-2-7s-10 7-6 13s15 6 18-3s-2-18-12-17', INK, 3.5) +
    line('M9 20c2-6 7-9 12-10', C.white, 2.5) +
    drop(40, 40, 3.5, C.blue),
  'pepper-sneeze':
    path('M8 22h17l-3 21q-6 3-11 0Z', C.dark) +
    path('M9 14h15l1 8H8Z', C.steel) +
    path('M11 29h12v7H11Z', C.red, 2) +
    circle(30, 17, 2, C.brown, 1.2) +
    circle(36, 12, 1.8, C.brown, 1.2) +
    circle(35, 22, 2.2, C.brown, 1.2) +
    circle(43, 17, 1.6, C.brown, 1.2) +
    circle(41, 27, 1.8, C.brown, 1.2) +
    line('M29 28l9 7M28 35l4 7', C.paper, 3),
  'seed-pod-mine':
    line('M24 5v7M8 14l6 5M40 14l-6 5M5 30h7M43 30h-7', INK, 5) +
    line('M24 5v7M8 14l6 5M40 14l-6 5M5 30h7M43 30h-7', C.brown, 2) +
    ball(24, 28, 14, C.leaf) +
    circle(24, 25, 5, C.red) +
    line('M5 45h38', C.brown, 3),
  'conker-splitter':
    ball(20, 29, 13, C.brown) +
    path('M15 18q5-6 11 0q-5 4-11 0Z', C.paper, 2) +
    ball(37, 14, 7, C.brown) +
    ball(40, 36, 5, C.brown) +
    line('M29 19l3-3M32 33l3 1', C.gold, 3),
  'acid-rain':
    path('M12 25a8 8 0 0 1 1-16q4-7 13-4q9-1 10 7q9 1 7 9q-2 4-7 4Z', C.purple) +
    shine('M15 13q4-5 9-4') +
    drop(14, 37, 4, C.green) +
    drop(25, 40, 4.5, C.green) +
    drop(36, 36, 4, C.green),
  'egg-timer':
    path(EGG, C.paper) +
    shade('M39 28c0 8-6 15-15 15 8-4 12-10 11-22Z') +
    circle(24, 29, 9, C.white) +
    line('M24 29v-6M24 29l5 2', INK, 2.5) +
    shine('M16 20q2-6 6-8') +
    spark(40, 9, 5, C.gold),
  'frost-lettuce':
    ball(24, 26, 17, C.cyan) +
    line('M12 26q6 2 12 16M36 24q-8 4-12 18M24 42V16M24 27l-8-9M24 24l8-8', C.teal, 2.5) +
    spark(39, 10, 7, C.white) +
    spark(8, 13, 4, C.white),
  'salt-lamp':
    path('M13 37q-5-14 4-24l8-7q12 8 12 20l-3 11Z', C.pink) +
    shade('M25 6q12 8 12 20l-3 11h-7q6-16-2-31Z') +
    shine('M17 30q-2-10 5-17') +
    path('M9 37h30v7H9Z', C.brown) +
    spark(40, 11, 5, C.gold) +
    spark(8, 14, 4, C.gold),
  'swap-slug':
    line('M10 20q3-13 20-11M38 28q-3 13-20 11', INK, 6) +
    line('M10 20q3-13 20-11M38 28q-3 13-20 11', C.gold, 3) +
    path('M28 3l9 7-10 6Z', C.gold) +
    path('M20 45l-9-7 10-6Z', C.gold) +
    ball(14, 30, 7, C.teal) +
    ball(34, 19, 7, C.orange),
};
