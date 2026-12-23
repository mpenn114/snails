import { C, INK, ball, circle, drop, line, path, shade, shell, shine, spark } from './parts.js';

/** A frilly lettuce head, centred on (24, 26). */
const lettuce = (fill: string, leaf: string): string =>
  path(
    'M8 30c-5-3-4-11 2-12 0-7 8-10 12-6 3-6 13-5 14 2 7-1 11 7 6 11 4 6-1 14-8 12-2 6-12 7-15 2-6 3-13-2-11-9Z',
    fill,
  ) +
  shade('M42 25c4 6-1 14-8 12-2 6-12 7-15 2 12 1 20-4 23-14Z') +
  line('M24 38c-1-8 0-13 3-19M23 30c-4-1-7-4-9-8M26 26c4 0 7-2 9-6', leaf, 2.5) +
  shine('M11 24c0-3 2-5 5-5');

/** Icon bodies of the garden expansion weapons, keyed by weapon id without the pack prefix. */
export const GARDEN_WEAPON_ICONS: Readonly<Record<string, string>> = {
  'lettuce-wall':
    path('M3 33h42v11H3Z', C.brown) +
    line('M17 33v11M31 33v11', INK, 2) +
    path('M4 33c-2-7 4-11 8-7 0-8 10-10 12-2 3-8 13-6 12 2 5-4 10 1 8 7Z', C.green) +
    line('M12 32l2-6M24 31v-8M36 32l-2-6', C.leaf, 2.5) +
    shine('M8 29c0-2 2-3 3-3') +
    spark(41, 11, 6, C.white),
  'dew-whirl':
    path(
      'M5 9c8-6 30-6 38 0-3 7-9 8-10 13s-5 6-5 11-3 8-6 12c-1-6-7-8-6-13s-6-6-6-11S7 16 5 9Z',
      C.cyan,
    ) +
    shade('M43 9c-3 7-9 8-10 13s-5 6-5 11-3 8-6 12c2-8 1-10 4-16s10-12 17-20Z') +
    line('M8 11c9 5 24 5 32 0M13 20c7 4 15 4 21 0M18 30c4 2 8 2 11 0', C.white, 2.8) +
    drop(40, 34, 4, C.blue) +
    drop(8, 34, 3, C.blue),
  'pepper-sneeze':
    path('M5 17h16l3 6v19c0 2-2 3-4 3H6c-2 0-3-1-3-3V23Z', C.dark) +
    path('M4 27h19v9H4Z', C.paper, 2) +
    path('M5 8h16v9H5Z', C.red) +
    circle(10, 12, 1.3, INK, 0) +
    circle(16, 12, 1.3, INK, 0) +
    circle(13, 31, 3, INK, 0) +
    path('M27 14c4-6 12-4 12 1 7 0 8 8 3 10 4 5-2 12-7 8-3 5-11 2-9-4Z', C.stone, 2) +
    circle(31, 19, 1.8, INK, 0) +
    circle(38, 24, 1.8, INK, 0) +
    circle(33, 28, 1.5, INK, 0) +
    line('M41 8l4-4M44 35l3 3M30 39l1 5', C.gold, 3),
  'boom-radish':
    line('M24 12c0-5 4-8 9-8', INK, 3) +
    circle(34, 4, 3, C.gold, 1.6) +
    path('M18 14c-2-7-7-8-10-7 0 5 4 9 10 7ZM26 14c1-7 7-9 11-7 0 5-4 9-11 7Z', C.leaf, 2) +
    ball(23, 28, 15, C.red) +
    line('M23 43v4', INK, 3) +
    line('M17 24c-3 3-3 6-1 8', INK, 2),
  'seed-pod-mine':
    line('M24 14V7', C.leaf, 4) +
    path('M24 7c2-6 9-6 12-3-2 5-8 6-12 3Z', C.green, 2) +
    line('M8 20l-5-4M40 20l5-4M7 36l-5 3M41 36l5 3', INK, 4) +
    ball(24, 29, 17, C.leaf) +
    line('M14 19c-5 8-5 15 0 21M34 19c5 8 5 15 0 21', INK, 2) +
    path('M14 26l8 3M34 26l-8 3', 'none', 3) +
    circle(19, 32, 2.5, C.red, 1.6) +
    circle(29, 32, 2.5, C.red, 1.6) +
    line('M19 40h10', INK, 2.5),
  'conker-splitter':
    path(
      'M24 3l4 7 8-4 1 9 9 1-5 8 6 6-8 3 2 9-9-1-2 8-6-7-6 7-2-8-9 1 2-9-8-3 6-6-5-8 9-1 1-9 8 4Z',
      C.green,
      2.2,
    ) +
    ball(24, 24, 11, C.brown) +
    path('M18 30c3-4 9-4 12 0-3 4-9 4-12 0Z', C.paper, 1.6) +
    spark(41, 41, 6),
  conker:
    ball(24, 25, 18, C.brown) +
    path('M14 35c4-9 16-9 20 0-5 9-15 9-20 0Z', C.paper, 2.2) +
    line('M11 21c3-7 9-10 15-9', C.orange, 2.5),
  'acid-rain':
    path('M11 29a9 9 0 0 1 0-18 12 12 0 0 1 22-4 10 10 0 0 1 6 19 7 7 0 0 1-5 3Z', C.green) +
    shade('M39 26a7 7 0 0 1-5 3H11c-3 0-6-1-7-4 14 5 30 4 35 1Z') +
    shine('M13 16c1-4 4-6 8-5') +
    circle(19, 19, 2.2, INK, 0) +
    circle(31, 19, 2.2, INK, 0) +
    line('M16 14l6 2M34 14l-6 2', INK, 2) +
    drop(13, 41, 3.5, C.green) +
    drop(25, 43, 3.5, C.green) +
    drop(37, 39, 3.5, C.green),
  'egg-timer':
    path('M24 4c10 0 17 14 17 24a17 17 0 0 1-34 0C7 18 14 4 24 4Z', C.paper) +
    shade('M41 28a17 17 0 0 1-29 12c14 4 27-6 24-24 3 4 5 8 5 12Z') +
    circle(24, 29, 11, C.white) +
    line('M24 22v7l5 3', C.red, 3) +
    line('M24 18v2M13 29h2M33 29h2M24 38v2', INK, 2) +
    shine('M13 19c2-5 5-8 8-9') +
    line('M5 12l5 4M43 12l-5 4', C.gold, 3),
  'frost-lettuce':
    lettuce(C.cyan, C.white) +
    spark(39, 9, 8, C.white) +
    spark(8, 41, 5, C.white) +
    spark(8, 10, 4, C.cyan),
  'salt-lamp':
    line('M5 16l-2-2M43 16l2-2M24 6V2M10 7L8 4M38 7l2-3', C.gold, 3) +
    path('M14 36c-4-9 1-16 3-22l7-5 8 6c1 8 6 13 2 21Z', C.pink) +
    shade('M32 15c1 8 6 13 2 21h-9l3-12Z') +
    line('M17 16l7 9 8-10M24 25l-3 11', INK, 1.8) +
    shine('M17 31c-1-5 1-9 3-13') +
    path('M10 36h28l-3 8H13Z', C.brown) +
    circle(24, 40, 2, C.gold, 1.5),
  'swap-slug':
    line('M9 19C12 7 30 4 38 14', C.white, 4) +
    path('M41 8l1 13-12-3Z', C.white, 2) +
    line('M39 29c-3 12-21 15-29 5', C.gold, 4) +
    path('M7 40l-1-13 12 3Z', C.gold, 2) +
    shell(15, 24, 9, C.orange) +
    shell(33, 25, 9, C.purple),
};
