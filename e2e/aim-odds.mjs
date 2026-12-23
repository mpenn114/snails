// How often an unaided human hits: crosshair, power meter and wind only. A model of the person
// (throws flat and hard, holds over the target as seen on screen, lobs only over an obstacle,
// corrects from where the shot fell) flown through the
// real shot physics on generated maps. Run after `pnpm build:packages`: `node e2e/aim-odds.mjs`.
import { createMatch } from '../packages/core/dist/sim/match.js';
import { predictHits, predictShot } from '../packages/core/dist/combat/predict-shot.js';
import { pebbleToss as shipped } from '../packages/content-base/dist/weapons/pebble-toss.js';

const SEEDS = Number(process.env.SEEDS ?? 8);
// Balance levers to try without changing the game: MAXSPEED (m/s) and BLAST (damage radius, m).
const MAX = Number(process.env.MAXSPEED ?? shipped.launch.maxSpeed);
const BLAST = process.env.BLAST;
const pebbleToss = {
  ...shipped,
  launch: { ...shipped.launch, maxSpeed: MAX },
  effects: shipped.effects.map((e) =>
    BLAST && e.type === 'damage' ? { ...e, radius: Number(BLAST) } : e,
  ),
};
/** Spread (standard deviations) of the person's errors. */
const SKILL = Number(process.env.SKILL ?? 1);
const HUMAN = {
  judge: 0.12 / SKILL,
  slider: 0.025 / SKILL,
  yaw: 0.02 / SKILL,
  pitch: 0.015 / SKILL,
  watch: 0.08 / SKILL,
};

let state = 12345;
const random = () => (state = (state * 48271) % 2147483647) / 2147483647;
const gauss = () => Math.sqrt(-2 * Math.log(random())) * Math.cos(2 * Math.PI * random());
const clamp = (v) => Math.min(1, Math.max(0.02, v));

const EYE = 1.25;
const speedOf = (power) => 3 + (MAX - 3) * power;
const DEG = Math.PI / 180;

/** The flat launch angle that carries `d` metres and `climb` up: a practised player's feel. */
function flatAngle(d, climb, power) {
  const v2 = speedOf(power) ** 2;
  const root = v2 * v2 - 9.81 * (9.81 * d * d + 2 * climb * v2);
  return root < 0 ? 42 * DEG : Math.atan((v2 - Math.sqrt(root)) / (9.81 * d));
}

/** Three shots at one target; returns at which shot it hit (1..3) or 0. */
function duel(match, me, target) {
  const scene = { terrain: match.grid, state: match.state, wind: match.state.wind };
  const dx = target.position.x - me.position.x;
  const dz = target.position.z - me.position.z;
  const d = Math.hypot(dx, dz);
  const bearing = Math.atan2(-dz, dx);
  const climb = target.position.y - me.position.y;
  const snails = match.state.teams.flatMap((t) => t.snails);
  const throwAt = (angle, power, facing = bearing) =>
    predictShot(scene, {
      snailId: me.id,
      position: me.position,
      facing,
      aim: { angle, power },
      weapon: pebbleToss,
    }).impact;
  const reach = (at) => (at ? Math.hypot(at.x - me.position.x, at.z - me.position.z) : Infinity);
  let power = d > 24 ? 1 : 0.8;
  // The target on screen sits this far below (or above) level; the throw is a hold over it.
  const seenAt = Math.atan2(climb - EYE, d);
  // Seeing the throw would plough into something in the way, a person lobs over it, softer.
  const flat = flatAngle(d, climb, power);
  const near = Math.min(0.7 * d, d - 3);
  const lobPower = (angle) => {
    const drop = 2 * Math.cos(angle) ** 2 * (d * Math.tan(angle) - climb);
    return drop > 0 ? clamp((Math.sqrt((9.81 * d * d) / drop) - 3) / (MAX - 3)) : power;
  };
  let angle0 = flat;
  for (let a = flat; a < 65 * DEG; a += 8 * DEG) {
    const p = a === flat ? power : lobPower(a);
    if (reach(throwAt(a, p)) >= near) {
      [angle0, power] = [a, p];
      break;
    }
  }
  let hold = angle0 - seenAt + (flat - seenAt) * gauss() * HUMAN.judge;
  power = clamp(power * (1 + gauss() * HUMAN.judge * 0.5));
  let turn = 0;
  for (let shot = 1; shot <= 3; shot++) {
    const angle = seenAt + hold + gauss() * HUMAN.pitch;
    const used = clamp(power + gauss() * HUMAN.slider);
    const at = throwAt(angle, used, bearing + turn + gauss() * HUMAN.yaw);
    if (at && predictHits(pebbleToss, at, snails, me.id).some((h) => h.snailId === target.id)) {
      return shot;
    }
    if (!at) {
      hold -= 6 * DEG;
      continue;
    }
    const seen = reach(at) * (1 + gauss() * HUMAN.watch);
    // Short: hold higher (and above the bank that stopped it); long: lower.
    // Stopped well short: something is in the way, throw higher. Otherwise trim the power
    // (the angle once the power is at an end).
    if (seen < 0.6 * d) hold += 8 * DEG;
    else {
      const next = power * (d / seen) ** 0.5;
      if (next > 1) hold += 0.5 * (d / seen - 1) * Math.max(8 * DEG, seenAt + hold);
      power = clamp(next);
    }
    const off = Math.atan2(-(at.z - me.position.z), at.x - me.position.x) - bearing;
    turn -= Math.atan2(Math.sin(off), Math.cos(off)) * 0.8;
  }
  return 0;
}

for (const style of ['island', 'canyon', 'highlands']) {
  const tally = new Map([10, 20, 35].map((d) => [d, [0, 0, 0, 0]]));
  for (let seed = 1; seed <= SEEDS; seed++) {
    const { sim } = createMatch({
      seed,
      teams: ['a', 'b'].map((id) => ({ id, name: id, colour: '#fff' })),
      terrain: { style, nx: 128, nz: 128 },
      settings: { snailsPerTeam: 6, mapStyle: style, wind: 'low' },
      weapons: [pebbleToss],
    });
    const match = { grid: sim.terrain, state: sim.state };
    const [a, b] = match.state.teams;
    for (const me of [...a.snails, ...b.snails]) {
      for (const target of (a.snails.includes(me) ? b : a).snails) {
        const d = Math.hypot(target.position.x - me.position.x, target.position.z - me.position.z);
        for (const [want, t] of tally) {
          if (Math.abs(d - want) > want * 0.2) continue;
          const hit = duel(match, me, target);
          t[0]++;
          for (let n = 1; n <= 3; n++) if (hit && hit <= n) t[n]++;
        }
      }
    }
  }
  for (const [d, [n, ...by]] of tally) {
    const pct = by.map((h) => `${Math.round((100 * h) / Math.max(1, n))}%`);
    console.log(`${style} ${d}m (n=${n}): 1st ${pct[0]}, by 2nd ${pct[1]}, by 3rd ${pct[2]}`);
  }
}
