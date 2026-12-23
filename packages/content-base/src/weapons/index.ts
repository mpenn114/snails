import { boomRadish } from './boom-radish.js';
import type { WeaponDefinition } from '@snails/core';
import { acidRain } from './acid-rain.js';
import { beetleBarrage } from './beetle-barrage.js';
import { conker, conkerSplitter } from './conker-splitter.js';
import { dewBomb } from './dew-bomb.js';
import { dewWhirl } from './dew-whirl.js';
import { eggTimer } from './egg-timer.js';
import { frostLettuce } from './frost-lettuce.js';
import { lettuceWall } from './lettuce-wall.js';
import { pebbleRoller } from './pebble-roller.js';
import { pebbleToss } from './pebble-toss.js';
import { pepperSneeze } from './pepper-sneeze.js';
import { radulaMissile } from './radula-missile.js';
import { saltLamp } from './salt-lamp.js';
import { saltShaker } from './salt-shaker.js';
import { seedPodMine } from './seed-pod-mine.js';
import { shellBash } from './shell-bash.js';
import { shellDrill } from './shell-drill.js';
import { slimeGrenade } from './slime-grenade.js';
import { slimeRope } from './slime-rope.js';
import { snailMail } from './snail-mail.js';
import { sporeCloud } from './spore-cloud.js';
import { swapSlug } from './swap-slug.js';

export {
  beetleBarrage,
  dewBomb,
  pebbleRoller,
  pebbleToss,
  radulaMissile,
  saltShaker,
  shellBash,
  shellDrill,
  slimeGrenade,
  slimeRope,
  snailMail,
  sporeCloud,
  lettuceWall,
  dewWhirl,
  pepperSneeze,
  seedPodMine,
  boomRadish,
  conkerSplitter,
  acidRain,
  eggTimer,
  frostLettuce,
  saltLamp,
  swapSlug,
  conker,
};

/**
 * Base-game weapons in picker order (the first is the default). To add a weapon: create
 * `weapons/<name>.ts` exporting a `satisfies WeaponDefinition` constant, then export it above
 * and list it here.
 */
export const weapons: WeaponDefinition[] = [
  pebbleToss,
  saltShaker,
  slimeGrenade,
  pebbleRoller,
  radulaMissile,
  dewBomb,
  shellDrill,
  shellBash,
  slimeRope,
  sporeCloud,
  beetleBarrage,
  snailMail,
  lettuceWall,
  dewWhirl,
  pepperSneeze,
  seedPodMine,
  boomRadish,
  conkerSplitter,
  acidRain,
  eggTimer,
  frostLettuce,
  saltLamp,
  swapSlug,
];

/** Sub-munitions spawned by other weapons; never offered to players. */
export const subMunitions: WeaponDefinition[] = [conker];
