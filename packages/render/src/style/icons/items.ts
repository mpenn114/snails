import { C, INK, ball, circle, line, path, shade, shell, shine, spark } from './parts.js';

/** A wooden box seen head on; `emblem` is drawn on its front. */
const box = (fill: string, emblem: string): string =>
  path('M5 14h38v29H5Z', fill) +
  shade('M43 14v29H5l3-4h30V14Z') +
  path('M3 8h42v8H3Z', fill) +
  line('M10 16v27M38 16v27', INK, 2) +
  shine('M7 11h16') +
  circle(24, 30, 10, C.white, 2.2) +
  emblem;

const cross = line('M24 24v12M18 30h12', C.red, 4.5);

/** Icons of things on the map (crates, barrels, mushrooms, mines), keyed by item name. */
export const ITEM_ICONS: Readonly<Record<string, string>> = {
  'health-crate': box(C.paper, cross),
  'calcium-crate': box(C.blue, path('M24 22l7 4v8l-7 4-7-4v-8Z', C.cyan, 2)),
  'supply-crate': box(C.brown, ball(24, 30, 6, C.stone)),
  'utility-crate': box(C.teal, line('M19 35l9-9M26 23a5 5 0 1 0 5 6', INK, 3.5)),
  'gadget-crate': box(
    C.orange,
    path('M24 21l2 4 5-1-2 5 4 3-5 2 1 5-5-2-5 2 1-5-5-2 4-3-2-5 5 1Z', C.stone, 1.8) +
      circle(24, 30, 2.5, INK, 0),
  ),
  'party-crate':
    box(C.purple, path('M17 37l7-15 7 15Z', C.gold, 2) + line('M21 29l8 4M19 33l6 3', C.red, 2)) +
    spark(8, 4, 4, C.pink) +
    spark(40, 4, 4, C.cyan),
  'mystery-crate': box(
    C.dark,
    line('M20 27c0-6 9-6 9-1 0 4-5 3-5 7', C.purple, 3.5) + circle(24, 36.5, 2, C.purple, 0),
  ),
  crate: box(C.brown, shell(24, 30, 6.5, C.orange)),
  barrel:
    path('M11 9h26c5 9 5 21 0 33H11c-5-12-5-24 0-33Z', C.red) +
    shade('M37 9c5 9 5 21 0 33h-8c5-10 5-23 0-33Z') +
    line('M9 17h30M9 34h30', INK, 4) +
    path('M24 19l7 12H17Z', C.gold, 2) +
    line('M24 23v3', INK, 2) +
    circle(24, 28.5, 1.2, INK, 0) +
    shine('M13 21v9'),
  mushroom:
    path('M17 27h14l3 16c-6 3-14 3-20 0Z', C.paper) +
    path('M3 27C3 13 13 6 24 6s21 7 21 21c-12 5-30 5-42 0Z', C.purple) +
    shade('M45 27c-12 5-30 5-42 0 20 1 30-6 30-19 8 3 12 10 12 19Z') +
    circle(15, 18, 4, C.white, 2) +
    circle(31, 16, 3, C.white, 2) +
    circle(36, 24, 2.5, C.white, 2) +
    line('M4 41l5-3M44 41l-5-3', C.gold, 3),
  mine:
    line('M24 8v8M9 17l6 6M39 17l-6 6M5 32h8M43 32h-8', INK, 5) +
    ball(24, 31, 13, C.dark) +
    circle(24, 31, 5, C.red) +
    line('M6 45h36', C.brown, 3),
};
