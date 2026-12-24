// One turn played by a person: look, think, walk if far, face the enemy, aim, fire.
import { bearing, between, flatDistance, gauss, profile, wrap } from './brain.mjs';
import { react, tried, under } from './drivers.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** Walk first when the nearest enemy is further than this (m). */
const FAR = Number(process.env.HUMAN_FAR ?? 18);
const AIM_TRIES = Number(process.env.HUMAN_AIM_TRIES ?? 6);

/** A frame for a person to look at, when HUMAN_SHOTS names a folder. */
async function snap(driver, name) {
  const dir = process.env.HUMAN_SHOTS;
  if (dir) await driver.page.screenshot({ path: `${dir}/${name}.png` }).catch(() => {});
}

const nearest = (world, me) =>
  world
    .living()
    .filter((s) => world.teamOf.get(s.id) !== world.teamOf.get(me.id))
    .sort((a, b) => flatDistance(me, a) - flatDistance(me, b))[0] ?? null;

const where = (world, id) => {
  const p = world.update().snail(id)?.position;
  // Height too: a jump on the spot lands where it started.
  return p ? `${p.x.toFixed(1)},${p.y.toFixed(1)},${p.z.toFixed(1)}` : '';
};

/** Moves the aim until the read-outs match what the player wants. */
async function aimAt(driver, world, id, yaw, deg, metrics) {
  const facing = async () => (await driver.yaw()) ?? world.update().snail(id)?.facing ?? 0;
  const read = async () => `${(await facing()).toFixed(3)}:${await driver.angle()}`;
  let sign = 1;
  await driver.takeAim();
  for (let i = 0; i < AIM_TRIES && (await driver.myTurn()); i++) {
    const turn = wrap(yaw - (await facing()));
    const lift = ((deg - (await driver.angle())) * Math.PI) / 180;
    if (Math.abs(turn) < 0.09 && Math.abs(lift) < 0.07) return;
    const seen = await tried(metrics, 'aim', read, () => driver.aimBy(turn * sign, lift));
    if (!seen && driver.pad) {
      const hit = await under(driver.page, driver.pad.x, driver.pad.y);
      console.log(`[human] dead drag over: ${hit}`);
    }
    // Turned the wrong way: this control's left is the other way round.
    if (Math.abs(wrap(yaw - (await facing()))) > Math.abs(turn) + 0.15) sign = -sign;
  }
}

/** Walks towards the target; returns true when the snail could not get anywhere. */
async function approach(driver, world, id, target, metrics) {
  const start = { ...world.snail(id).position };
  await aimAt(driver, world, id, bearing(start, target.position), await driver.angle(), metrics);
  const read = () => where(world, id);
  await tried(metrics, 'walk', read, () => driver.walk(between(1200, 2200)));
  const moved = () => flatDistance(world.update().snail(id)?.position ?? start, start);
  if (moved() >= 0.4) return false;
  driver.otherWay?.();
  metrics.stuckEvents++;
  await tried(metrics, 'jump', read, () => driver.jump());
  await sleep(1200);
  await tried(metrics, 'walk', read, () => driver.walk(1200));
  return moved() < 0.4;
}

/** What a person does when told the shot is blocked: aim higher, try another snail, walk. */
async function unblock(driver, world, id, target, metrics) {
  const me = () => world.update().snail(id).position;
  const stillBlocked = async () => (await sleep(800), driver.blocked());
  const lift = async (at) => {
    for (const deg of [30, 45]) {
      await aimAt(driver, world, id, bearing(me(), at), deg, metrics);
      if (!(await stillBlocked())) return true;
    }
    return false;
  };
  metrics.blockedShots++;
  if (await lift(target.position)) return console.log('[human] unblocked by aiming higher');
  const other = world
    .living()
    .find((s) => s.id !== target.id && world.teamOf.get(s.id) !== world.teamOf.get(id));
  if (other && (await lift(other.position))) return console.log('[human] unblocked: new target');
  await approach(driver, world, id, target, metrics);
  if (await lift(target.position)) return console.log('[human] unblocked by walking');
  metrics.blockedTurns = (metrics.blockedTurns ?? 0) + 1;
  console.log('[human] turn ends blocked');
}

/** Plays the current turn for snail `id`, ranging from where the last shot fell. */
export async function playTurn(driver, world, ranging, id, metrics) {
  const me = () => world.update().snail(id);
  await sleep(between(...profile.think));
  const target = nearest(world, me());
  if (!target) return;
  if (flatDistance(me().position, target.position) > FAR) {
    if (await approach(driver, world, id, target, metrics)) metrics.stuckTurns++;
  }
  if (!(await driver.myTurn())) return;
  const from = { ...me().position };
  const at = { ...target.position };
  // What a player sees from the snail's eyes: is there ground in the way?
  const blocked = await world.blocked?.(from, at);
  const aim = ranging.aim(target.id, from, at, blocked);
  await driver.takeAim();
  await driver.nextTarget();
  const deg = ((aim.angle + gauss(profile.angle)) * 180) / Math.PI;
  await aimAt(driver, world, id, aim.yaw + gauss(profile.facing), deg, metrics);
  await react();
  await driver.powerTo(Math.min(1, Math.max(0.1, aim.power + gauss(profile.power))));
  if (await driver.blocked?.()) await unblock(driver, world, id, target, metrics);
  metrics.aimDistance = flatDistance(from, at);
  await snap(driver, `${world.turns}-aim`);
  const turn = world.turns;
  world.impact = null;
  const fired = () => `${metrics.shots.bot}:${world.update().turns !== turn}`;
  if (!(await tried(metrics, 'fire', fired, () => driver.fire(), 8000))) {
    if (driver.pad) console.log('[human] dead fire tap');
    return;
  }
  for (let i = 0; i < 40 && !world.update().impact; i++) await sleep(150);
  await snap(driver, `${world.turns}-after`);
  if (world.impact) ranging.saw(target.id, from, at, world.impact);
}
