import { C, INK, ball, circle, drop, line, path, shade, shell, shine, spark } from './parts.js';
import { WEAPON_ICONS } from './weapons.js';

const HEX = 'M24 2l19 11v22L24 46 5 35V13Z';

/** The capstone emblem: a golden spiral medallion with a branch badge. */
function great(badge: string): string {
  return (
    path(HEX, C.gold) +
    shade('M43 13v22L24 46V36c11-3 17-12 19-23Z') +
    shell(22, 22, 13, C.orange) +
    badge
  );
}

const badge = (body: string): string => circle(36, 36, 10, C.white) + body;

/** Icon bodies (48x48) of the base technologies, keyed by technology id. */
export const TECH_ICONS: Readonly<Record<string, string>> = {
  'beetle-calls':
    path('M5 20c9-2 17-7 24-13v30c-7-6-15-11-24-11Z', C.gold) +
    path('M5 17h7v12H5Z', C.brown) +
    line('M34 15c3 3 3 11 0 14M39 10c6 6 6 18 0 24', C.paper, 3) +
    ball(17, 37, 7, C.red) +
    line('M17 31v13', INK, 2),
  burrow:
    path('M2 42c5-18 14-22 22-22s17 4 22 22Z', C.brown) +
    path('M15 42c1-10 5-14 9-14s8 4 9 14Z', INK) +
    shade('M46 42c-4-14-10-20-18-22 8 6 10 12 11 22Z') +
    shell(24, 13, 9, C.orange) +
    line('M7 45h34', C.leaf, 3),
  'calcified-shell':
    shell(23, 25, 19, C.paper) + circle(37, 11, 8, C.green) + line('M37 7v8M33 11h8', '#fff', 3),
  'crystal-lattice':
    path('M24 3l13 13-5 27H16l-5-27Z', C.cyan) +
    line('M11 16h26M24 3l-6 13 6 27 6-27Z', INK, 1.8) +
    shade('M37 16l-5 27h-8l6-27Z') +
    shine('M16 17l3 16') +
    spark(40, 37, 7, C.white),
  'egg-hunt':
    path('M22 4c9 0 15 13 15 23a15 15 0 0 1-30 0C7 17 13 4 22 4Z', C.paper) +
    line('M8 24l5 4 5-5 5 5 5-5 5 5 4-4', C.blue, 3) +
    shine('M13 20c2-6 5-9 8-10') +
    circle(34, 33, 8, C.cyan) +
    line('M40 39l5 5', INK, 6),
  'eye-stalk-optics':
    line('M17 44C17 34 14 30 13 20M31 44c0-10 3-14 4-24', INK, 8) +
    line('M17 44C17 34 14 30 13 20M31 44c0-10 3-14 4-24', C.green, 3.5) +
    ball(13, 14, 10, C.white) +
    ball(35, 14, 10, C.white) +
    circle(15, 15, 4, INK, 0) +
    circle(33, 15, 4, INK, 0) +
    circle(16, 13, 1.5, '#fff', 0) +
    circle(34, 13, 1.5, '#fff', 0),
  'great-spiral-arsenal': great(badge(line('M31 41l10-10M31 31l10 10', C.red, 4))),
  'great-spiral-citadel': great(badge(path('M36 28l7 3c0 6-3 10-7 12-4-2-7-6-7-12Z', C.blue, 2))),
  'great-spiral-glide': great(
    badge(path('M29 40c2-9 7-12 14-11-2 2-2 3-4 3 1 2-1 3-3 3 0 2-2 3-7 5Z', C.cyan, 2)),
  ),
  'great-spiral-oracle': great(
    badge(path('M28 36c4-8 12-8 16 0-4 8-12 8-16 0Z', C.purple, 2) + circle(36, 36, 2.5, INK, 0)),
  ),
  'heavy-pebbles':
    ball(15, 33, 11, C.stone) +
    ball(33, 34, 10, C.stone) +
    ball(24, 19, 13, C.steel) +
    path('M36 3l8 8h-4v7h-8v-7h-4Z', C.orange, 2),
  'hop-training':
    path('M24 3l13 14h-7v9H18v-9h-7Z', C.green) +
    line('M14 31h20M16 36h16', C.paper, 3) +
    shell(24, 40, 7, C.orange),
  'iron-plating':
    path('M24 3l18 7c0 18-7 29-18 35C13 39 6 28 6 10Z', C.steel) +
    shade('M42 10c0 18-7 29-18 35V3Z') +
    shine('M11 13c0 9 2 15 6 21') +
    circle(13, 13, 2, C.dark, 1.5) +
    circle(35, 13, 2, C.dark, 1.5) +
    circle(24, 39, 2, C.dark, 1.5) +
    shell(24, 22, 10, C.stone),
  'lubricated-foot':
    path(
      'M5 34c2-7 9-7 15-7 3-9 4-17 11-17 6 0 9 6 9 12 0 10-4 18-16 18H9c-3 0-5-3-4-6Z',
      C.green,
    ) +
    line('M31 11l-3-7M37 11l4-7', INK, 3) +
    circle(32, 18, 2.5, INK, 0) +
    line('M3 45h14M22 45h20', C.cyan, 3.5) +
    drop(11, 18, 4, C.cyan),
  'radula-guidance':
    circle(24, 24, 19, C.dark) +
    circle(24, 24, 12, C.cyan) +
    circle(24, 24, 5, C.red) +
    line('M24 2v11M24 35v11M2 24h11M35 24h11', INK, 5) +
    line('M24 2v11M24 35v11M2 24h11M35 24h11', C.gold, 2.2),
  regrowth:
    shell(22, 28, 16, C.paper) +
    path('M33 20c-3-10 3-16 13-16 1 10-4 16-13 16Z', C.green) +
    line('M33 20l8-10', INK, 2) +
    line('M14 14l3 8-4 6', INK, 2),
  'salt-mining':
    path('M6 41l6-15 9 6 5-14 10 14 6-4 2 13Z', C.white) +
    shade('M26 18l10 14 6-4 2 13H30Z') +
    line('M12 8l21 21', INK, 8) +
    line('M12 8l21 21', C.brown, 4) +
    path('M4 17C8 7 17 3 28 6c-7 2-13 6-18 15Z', C.steel),
  'scouting-mist':
    circle(27, 19, 13, C.cyan) +
    shine('M20 17c1-4 4-6 7-6') +
    line('M18 29L7 41', INK, 8) +
    line('M18 29L7 41', C.brown, 3.5) +
    line('M17 36h18c6 0 6 8 1 7M24 30h18M28 44H16', C.paper, 3.5),
  'slime-rope': WEAPON_ICONS['slime-rope'] ?? '',
  'snail-mail': WEAPON_ICONS['snail-mail'] ?? '',
  'spiked-whorl':
    path(
      'M24 1l5 10H19ZM43 10l-4 12-8-8ZM47 30l-11 5 1-12ZM5 10l12 4-8 8ZM1 30l10-7 1 12ZM24 47l-6-10h12Z',
      C.steel,
      2,
    ) + shell(24, 24, 15, C.red),
  'sticky-climb':
    path('M30 3h14v42H24c2-8 9-10 8-18s-4-12-2-24Z', C.brown) +
    shade('M38 3h6v42h-9c8-12 6-28 3-42Z') +
    shell(17, 21, 11, C.orange) +
    path('M12 33c6-2 11 0 18-2 3 8-3 12-6 8-2 8-8 6-8 1-3 2-7-2-4-7Z', C.green, 2) +
    line('M6 12l5-6 5 6', C.paper, 3),
  'sticky-slime':
    path(
      'M7 14c5-9 28-11 35-1 4 6 1 12-3 11s-4 8-8 8-2-7-6-6-1 17-8 17-3-15-8-15-6 3-8-1-1-10 6-13Z',
      C.green,
    ) +
    shine('M13 14c4-4 11-5 16-4', 3.5) +
    circle(30, 18, 2.5, C.leaf, 0) +
    drop(38, 40, 4, C.green),
  'weather-vane':
    line('M24 14v31M14 45h20', INK, 5) +
    line('M24 14v31', C.brown, 2) +
    path('M4 15l11-8v5h21l8-5-3 8 3 8-8-5H15v5Z', C.gold) +
    ball(24, 29, 5, C.red) +
    spark(39, 36, 5, C.cyan),
};
