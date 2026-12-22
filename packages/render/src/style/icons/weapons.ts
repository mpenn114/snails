import { C, INK, ball, circle, drop, line, path, shade, shell, shine, spark } from './parts.js';

const PEBBLE = 'M9 30c-1-8 7-16 17-15s14 9 12 16-11 10-18 9-10-4-11-10Z';

/** Icon bodies (48x48) of the base weapons, keyed by weapon id without the pack prefix. */
export const WEAPON_ICONS: Readonly<Record<string, string>> = {
  'pebble-toss':
    line('M4 16l9 4M3 25h8M7 8l8 8', C.paper, 3) +
    path(PEBBLE, C.stone) +
    shade('M38 27c0 9-10 14-18 13 8-1 16-6 18-13Z') +
    shine('M15 27c1-4 5-7 10-7') +
    circle(27, 30, 2, C.dark, 0),
  'salt-shaker':
    path('M13 20h22l-2 21c0 2-2 3-4 3H19c-2 0-4-1-4-3Z', C.steel) +
    shade('M29 20h6l-2 21c0 2-2 3-4 3h-3Z') +
    path('M14 30h20v6H14Z', C.red, 2) +
    path('M12 14c0-6 5-10 12-10s12 4 12 10v6H12Z', C.orange) +
    circle(19, 11, 1.4, INK, 0) +
    circle(25, 9, 1.4, INK, 0) +
    circle(29, 13, 1.4, INK, 0) +
    shine('M18 25v15') +
    spark(41, 8, 6, C.white) +
    spark(7, 10, 4, C.white),
  'slime-grenade':
    ball(23, 29, 15, C.green) +
    path('M17 9h12v7H17Z', C.steel) +
    line('M29 11c8-2 11 3 10 10', INK, 5) +
    line('M29 11c8-2 11 3 10 10', C.gold, 2) +
    path('M10 31c4 3 5-2 9 0s3 7 8 6 4-6 11-6c-1 8-7 13-15 13S11 39 10 31Z', C.leaf, 2) +
    drop(41, 39, 3.5, C.green),
  'pebble-roller':
    line('M3 40h14M2 31h9M6 22h7', C.paper, 3) +
    ball(29, 27, 16, C.stone) +
    line('M22 18l6 7-3 6 7 5M34 20l-2 6', INK, 2) +
    line('M13 45h32', C.brown, 3),
  'radula-missile':
    path('M10 38l-6 6 3-11 8-3Z', C.orange) +
    path('M12 28L6 29l8-10 7 1ZM20 36l-1 8 10-9-1-6Z', C.red) +
    path('M12 30C20 14 31 6 43 5c-1 12-9 23-25 31Z', C.paper) +
    shade('M43 5c-1 12-9 23-25 31l-3-3C27 26 37 17 43 5Z') +
    path('M33 7c4-2 7-2 10-2 0 3 0 6-2 10Z', C.red, 2) +
    circle(29, 19, 5, C.cyan) +
    shine('M26.5 18a3 3 0 0 1 2.5-2') +
    spark(7, 39, 4),
  'dew-bomb':
    path('M24 4c3 9 16 17 16 26a16 16 0 0 1-32 0c0-9 13-17 16-26Z', C.blue) +
    shade('M40 30a16 16 0 0 1-26 12c10 2 22-5 21-19 3 2 5 5 5 7Z') +
    shine('M14 31c0-5 3-8 6-11', 3.5) +
    circle(18, 37, 1.8, '#fff', 0) +
    path('M20 5h8l-2 5h-4Z', C.red, 2) +
    drop(41, 13, 3.5, C.cyan) +
    drop(7, 16, 2.5, C.cyan),
  'shell-drill':
    path('M20 31l24 13-9-26Z', C.steel) +
    line('M27 27l8 14M32 24l7 14', INK, 2) +
    shade('M44 44l-9-26 1 18Z') +
    shell(19, 20, 15, C.orange) +
    line('M39 8l4-4M42 15h5M31 6V2', C.gold, 3),
  'shell-bash':
    path('M33 6l3 9 9-4-5 9 7 5-10 2 3 10-9-7Z', C.gold) +
    line('M3 17h8M2 27h9M5 37h8', C.paper, 3) +
    shell(21, 28, 15, C.red),
  'slime-rope':
    line('M8 42C10 28 26 36 24 24s10-9 14-13', INK, 9) +
    line('M8 42C10 28 26 36 24 24s10-9 14-13', C.green, 4.5) +
    path('M33 5c7-3 13 3 10 10-2 4-8 4-11 0s-2-8 1-10Z', C.leaf) +
    shine('M35 8c2-1 4-1 5 0') +
    ball(9, 40, 6, C.orange) +
    drop(31, 37, 4, C.green),
  'spore-cloud':
    path(
      'M12 34a8 8 0 0 1 0-16 10 10 0 0 1 17-7 9 9 0 0 1 13 9 8 8 0 0 1-4 15 9 9 0 0 1-14 2 9 9 0 0 1-12-3Z',
      C.purple,
    ) +
    shade('M42 20a8 8 0 0 1-4 15 9 9 0 0 1-14 2 9 9 0 0 1-12-3c14 3 28-3 30-14Z') +
    shine('M14 22c0-4 4-7 8-6') +
    circle(19, 27, 3, C.green, 2) +
    circle(29, 20, 2.5, C.green, 2) +
    circle(32, 29, 3.5, C.green, 2) +
    circle(9, 43, 2.5, C.purple, 2) +
    circle(39, 43, 3, C.purple, 2),
  'beetle-barrage':
    line('M14 14l-7-7M34 14l7-7M11 27l-8-1M37 27l8-1M13 38l-6 6M35 38l6 6', INK, 3) +
    circle(24, 13, 7, C.dark) +
    ball(24, 29, 14, C.red) +
    line('M24 15v28', INK, 2.5) +
    circle(17, 26, 2.8, INK, 0) +
    circle(31, 26, 2.8, INK, 0) +
    circle(19, 36, 2.2, INK, 0) +
    circle(29, 36, 2.2, INK, 0),
  'snail-mail':
    path('M4 13h36v27H4Z', C.paper) +
    shade('M4 40l15-13h6l15 13Z') +
    line('M5 14l17 16 17-16M5 39l13-13M39 39L26 26', INK, 2) +
    shell(34, 33, 11, C.orange) +
    spark(42, 9, 6),
};
