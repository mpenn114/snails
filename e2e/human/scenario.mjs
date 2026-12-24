// Runs one match to its end (or the time cap) and prints one JSON result line.
import { chromium, devices, startServer, until, watch } from '../lib.mjs';
import { createRanging, createWorld } from './brain.mjs';
import { PHONE, phoneDriver, soloDriver } from './drivers.mjs';
import { createMetrics, summarise } from './metrics.mjs';
import { playTurn } from './turn.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const slow = { timeout: 120000, noWaitAfter: true };

async function startSolo(tv, style) {
  await tv.click('.solo-btn', slow);
  await tv.click(`[data-act="map"][data-v="${style}"]`, slow);
  const level = process.env.HUMAN_LEVEL;
  if (level) await tv.click(`[data-act="difficulty"][data-v="${level}"]`, slow);
  await tv.click('.s-start', slow);
}

async function startParty(browser, base, tv, style, errors) {
  await tv.waitForFunction(
    () => document.querySelector('.lobby .code')?.textContent?.trim(),
    null,
    {
      timeout: 120000,
    },
  );
  const code = (await tv.locator('.lobby .code').first().textContent()).trim();
  const phones = [];
  for (const name of ['Ann', 'Bob']) {
    const ctx = await browser.newContext({
      ...devices['Pixel 7'],
      viewport: { width: 839, height: 390 },
      deviceScaleFactor: 1,
    });
    const page = await ctx.newPage();
    const frames = watch(page, name, errors);
    await page.goto(`${base}/?room=${code}`);
    await page.fill('#name', name);
    await page.fill('#room', code);
    await page.click(PHONE.join, slow);
    await page.click(PHONE.ready, slow);
    phones.push({ page, driver: phoneDriver(page, frames.sent), frames });
  }
  const host = phones[0].page;
  await host.click(PHONE.settings, slow);
  await host.selectOption(PHONE.map, style);
  // Software rendering makes every input take seconds here: give turns the longest timer.
  await host.fill('.lobby .settings input.turn', '120');
  await host.press('.lobby .settings input.turn', 'Tab');
  await host.click(PHONE.start, slow);
  return phones;
}

/** Counts how often the active snail is outside the TV's picture. */
function watchCamera(tv, world, metrics) {
  return setInterval(async () => {
    const snail = world.update().snail(world.turn?.snailId);
    if (!snail || world.ended) return;
    const seen = await tv
      .evaluate(({ x, y, z }) => {
        const cam = window.__snailsCamera?.();
        if (!cam) return null;
        const p = cam.position.clone().set(x, y, z).project(cam);
        return Math.abs(p.x) <= 1 && Math.abs(p.y) <= 1 && p.z < 1;
      }, snail.position)
      .catch(() => null);
    if (seen === null) return;
    metrics.samples++;
    if (!seen) metrics.offScreen++;
  }, 1000);
}

/** The driver whose turn it is (null while a CPU plays). */
function driverFor(world, mode, solo, phones) {
  const player = world.players.find((p) => p.id === world.turn.activePlayerId);
  if (!player || player.cpu) return null;
  if (mode === 'solo') return solo;
  return (
    phones.find((p) => p.frames.some((f) => f.playerId === player.id))?.driver ??
    phones[player.teamId === world.match.teams[0].id ? 0 : 1].driver
  );
}

async function playMatch({ world, mode, solo, phones, metrics, deadline }) {
  const ranging = createRanging();
  let done = 0;
  while (!world.update().ended && Date.now() < deadline) {
    if (!world.match || !world.snap || !world.turn || world.turns === done) {
      await sleep(250);
      continue;
    }
    done = world.turns;
    const driver = driverFor(world, mode, solo, phones);
    console.log(`[human] turn ${done}: ${world.turn.teamId} ${driver ? 'bot' : 'cpu'}`);
    if (!driver) continue;
    const ready = await until('controls', () => driver.myTurn(), 30000).catch(() => false);
    if (!ready || world.update().turns !== done) continue;
    const started = Date.now();
    const shots = metrics.shots.bot;
    metrics.botTurns++;
    await playTurn(driver, world, ranging, world.turn.snailId, metrics).catch((e) =>
      console.log(`[human] turn ${done}: ${e.message.split('\n')[0]}`),
    );
    metrics.turnSeconds.push((Date.now() - started) / 1000);
    await sleep(1500);
    if (metrics.shots.bot === shots) metrics.noShotTurns++;
    console.log(`[human] turn ${done} done, shots ${metrics.shots.bot}, hits ${metrics.hits.bot}`);
  }
}

export async function runScenario(mode, style, minutes) {
  const errors = [];
  const { server, base } = await startServer();
  const browser = await chromium.launch({
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  const started = Date.now();
  try {
    const ctx = await browser.newContext({ viewport: { width: 640, height: 360 } });
    const tv = await ctx.newPage();
    const frames = watch(tv, 'display', errors);
    await tv.goto(`${base}/display/?tier=low`);
    let world = null;
    const bots = () =>
      new Set(
        world.players.filter((p) => !p.cpu && p.role === 'controller').flatMap((p) => p.teamIds),
      );
    const metrics = createMetrics((team) => bots().has(team));
    world = createWorld(frames, metrics.event);
    const phones = mode === 'party' ? await startParty(browser, base, tv, style, errors) : [];
    if (mode === 'solo') await startSolo(tv, style);
    await until('match start', () => world.update().match && world.snap, 180000);
    const camera = watchCamera(tv, world, metrics);
    const deadline = Date.now() + minutes * 60000;
    world.blocked = (a, b) =>
      tv.evaluate(
        ([p, q]) => {
          const at = (t, k) => p[k] + (q[k] - p[k]) * t;
          const line = Array.from({ length: 40 }, (_, i) => ({
            x: at(i / 40, 'x'),
            y: at(i / 40, 'y') + 1,
            z: at(i / 40, 'z'),
          }));
          return window.__snailsArcs([line])[0] >= 0;
        },
        [a, b],
      );
    await playMatch({
      world,
      mode,
      solo: soloDriver(tv, () => world.update().snail(world.turn?.snailId)?.facing),
      phones,
      metrics,
      deadline,
    });
    clearInterval(camera);
    metrics.pageErrors = errors.length;
    errors.forEach((e) => console.log(`[human] ${e}`));
    const name = `${mode}-${style}-${process.env.HUMAN_LEVEL ?? 'regular'}`;
    const row = summarise(name, metrics, world, (Date.now() - started) / 1000);
    console.log(`RESULT ${JSON.stringify(row)}`);
  } finally {
    await browser.close();
    server.kill();
  }
}
