// How often an unaided human hits: crosshair, power meter and wind only. A model of the person
// (rough feel for distance, shaky slider, corrects from where the shot fell) flown through the
// real shot physics on generated maps. Run after `pnpm build:packages`: `node e2e/aim-odds.mjs`.
import { createMatch } from '../packages/core/dist/sim/match.js';
import { predictHits, predictShot } from '../packages/core/dist/combat/predict-shot.js';
import { pebbleToss } from '../packages/content-base/dist/weapons/pebble-toss.js';

const SEEDS = Number(process.env.SEEDS ?? 8);
/** Spread (standard deviations) of the person's errors. */
const SKILL = Number(process.env.SKILL ?? 1);
const HUMAN = {
  judge: 0.12 / SKILL,
  slider: 0.025 / SKILL,
  yaw: 0.02 / SKILL,
  pitch: 0.05 / SKILL,
  watch: 0.08 / SKILL,
};

let state = 12345;
const random = () => (state = (state * 48271) % 2147483647) / 2147483647;
const gauss = () => Math.sqrt(-2 * Math.log(random())) * Math.cos(2 * Math.PI * random());
const clamp = (v) => Math.min(1, Math.max(0.02, v));

/** The power that carries `d` metres over flat ground at `angle`: a practised player's feel. */
const feel = (d, angle) => (Math.sqrt((d * 9.81) / Math.sin(2 * angle)) - 3) / 17;

/** Three shots at one target; returns at which shot it hit (1..3) or 0. */
function duel(match, me, target) {
  const scene = { terrain: match.grid, state: match.state, wind: match.state.wind };
  const dx = target.position.x - me.position.x;
  const dz = target.position.z - me.position.z;
  const d = Math.hypot(dx, dz);
  const bearing = Math.atan2(-dz, dx);
  const snails = match.state.teams.flatMap((t) => t.snails);
  // Seeing a bank in the way from the snail's eyes, a person aims higher.
  const clear = (a) => {
    const aim = { angle: a, power: clamp(feel(d, a)) };
    const from = { snailId: me.id, position: me.position, facing: bearing, aim };
    const at = predictShot(scene, { ...from, weapon: pebbleToss }).impact;
    return !at || Math.hypot(at.x - me.position.x, at.z - me.position.z) > Math.min(6, 0.6 * d);
  };
  const lift = [0.65, 0.9, 1.15].find(clear) ?? 1.15;
  const angle = lift + gauss() * HUMAN.pitch;
  // Height seen: aim the power a little long uphill, short downhill.
  const climb = target.position.y - me.position.y;
  let power = feel(Math.max(2, d + climb), lift) * (1 + gauss() * HUMAN.judge);
  let turn = 0;
  for (let shot = 1; shot <= 3; shot++) {
    const aim = { angle, power: clamp(power + gauss() * HUMAN.slider) };
    const facing = bearing + turn + gauss() * HUMAN.yaw;
    const flown = predictShot(scene, {
      snailId: me.id,
      position: me.position,
      facing,
      aim,
      weapon: pebbleToss,
    });
    const at = flown.impact;
    if (at && predictHits(pebbleToss, at, snails, me.id).some((h) => h.snailId === target.id)) {
      return shot;
    }
    if (!at) {
      power -= 0.12;
      continue;
    }
    const fell = Math.hypot(at.x - me.position.x, at.z - me.position.z);
    const seen = fell * (1 + gauss() * HUMAN.watch);
    power = clamp(aim.power * (d / Math.max(1, seen)) ** 0.45);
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
