// One turn played by a person: look, think, walk if far, face the enemy, aim, fire.
import { NOISE, bearing, between, flatDistance, gauss, solveAim } from './brain.mjs';
import { faceTowards, react, tried } from './drivers.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** Walk first when the nearest enemy is further than this (m). */
const FAR = 18;

const nearest = (world, me) =>
  world
    .living()
    .filter((s) => world.teamOf.get(s.id) !== world.teamOf.get(me.id))
    .sort((a, b) => flatDistance(me, a) - flatDistance(me, b))[0] ?? null;

const where = (world, id) => {
  const p = world.update().snail(id)?.position;
  return p ? `${p.x.toFixed(1)},${p.z.toFixed(1)}` : '';
};

/** Walks towards the target; returns true when the snail could not get anywhere. */
async function approach(driver, world, id, target, metrics) {
  const start = { ...world.snail(id).position };
  await faceTowards(driver, world, id, bearing(start, target.position), metrics);
  const read = () => where(world, id);
  await tried(metrics, 'walk', read, () => driver.walk(between(1200, 2200)));
  const moved = () => flatDistance(world.update().snail(id)?.position ?? start, start);
  if (moved() >= 0.4) return false;
  metrics.stuckEvents++;
  await tried(metrics, 'jump', read, () => driver.jump());
  await sleep(1200);
  await tried(metrics, 'walk', read, () => driver.walk(1200));
  return moved() < 0.4;
}

/** Plays the current turn for snail `id`. */
export async function playTurn(driver, world, grid, id, metrics) {
  const me = () => world.update().snail(id);
  await sleep(between(1200, 2800));
  const target = nearest(world, me());
  if (!target) return;
  if (flatDistance(me().position, target.position) > FAR) {
    if (await approach(driver, world, id, target, metrics)) metrics.stuckTurns++;
  }
  if (!(await driver.myTurn())) return;
  const from = me().position;
  await faceTowards(
    driver,
    world,
    id,
    bearing(from, target.position) + gauss(NOISE.facing),
    metrics,
  );
  const aim = solveAim(world, grid, from, target.position);
  const wantDeg = ((aim.angle + gauss(NOISE.angle)) * 180) / Math.PI;
  for (let i = 0; i < 3; i++) {
    const now = await driver.angle();
    const error = wantDeg - now;
    if (!Number.isFinite(error) || Math.abs(error) < 4) break;
    await tried(
      metrics,
      'aim',
      () => driver.angle(),
      () => driver.aimBy((error * Math.PI) / 180),
    );
  }
  await react();
  await driver.powerTo(Math.min(1, Math.max(0.1, aim.power + gauss(NOISE.power))));
  const turn = world.turns;
  const fired = () => `${metrics.shots.bot}:${world.update().turns !== turn}`;
  await tried(metrics, 'fire', fired, () => driver.fire(), 8000);
}
