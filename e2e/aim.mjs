// A scripted "human" aims with nothing but drags, the power slider and taps, and has to hit a
// named enemy at about 10, 20 and 35 m within two shots, on three maps. Run after `pnpm build`:
// `NODE_PATH=$(npm root -g) node e2e/aim.mjs` (MAPS=island,canyon DIST=10,20 SHOTS_DIR=out).
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium, devices, fail, startServer, step, until, watch } from './lib.mjs';

const out = resolve(process.env.SHOTS_DIR ?? 'shots-out/aim');
mkdirSync(out, { recursive: true });
const MAPS = (process.env.MAPS ?? 'island,canyon,highlands').split(',');
const DISTANCES = (process.env.DIST ?? '10,20,35').split(',').map(Number);
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const LAND = { width: 844, height: 390 };

const shot = (page, name) => page.screenshot({ path: join(out, `${name}.png`), timeout: 180000 });
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const yaw = (a, b) => Math.atan2(-(b.z - a.z), b.x - a.x);
const flat = (a, b) => Math.hypot(b.x - a.x, b.z - a.z);

/** Positions, names and teams as this phone has been told them. */
function world(frames) {
  const start = frames.findLast((m) => m.type === 'matchStarted');
  const snap = frames.findLast((m) => m.type === 'snapshot');
  const at = new Map(
    snap.snails.map((s) => [s[0], { x: s[1] / 1000, y: s[2] / 1000, z: s[3] / 1000, hp: s[8] }]),
  );
  const snails = start.teams.flatMap((t) =>
    t.snails.map((s) => ({ ...s, team: t.id, ...at.get(s.id) })),
  );
  return { snails, activeId: snap.turn[1] };
}

async function drag(page, dx, dy) {
  const { width, height } = page.viewportSize();
  const from = { x: width * 0.45, y: height * 0.45 };
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  for (let i = 1; i <= 6; i++) {
    await page.mouse.move(from.x + (dx * i) / 6, from.y + (dy * i) / 6);
    await page.waitForTimeout(16);
  }
  await page.mouse.up();
}

async function setPower(page, power) {
  const box = await page.locator('.ctl-power-track').boundingBox();
  if (!box) {
    await shot(page, 'debug');
    fail(
      `no slider: ${await page.evaluate(() => document.querySelector('.ctl').className + ' ' + innerWidth + 'x' + innerHeight)}`,
    );
  }
  const x = box.x + box.width / 2;
  await page.mouse.move(x, box.y + box.height * (1 - power));
  await page.mouse.down();
  await page.mouse.up();
}

/** Where the landing cam says the shot comes down, and who it names. */
async function landing(page) {
  await page.waitForTimeout(350);
  return page.evaluate(() => {
    const el = document.querySelector('.ctl-land.on');
    if (!el) return null;
    const [x, y, z] = el.dataset.impact.split(',').map(Number);
    return { x, y, z, names: [...el.querySelectorAll('li span')].map((s) => s.textContent) };
  });
}

/**
 * Adjusts until the landing cam names the target (or gives up). Radians per dragged pixel is
 * learnt from the screen height, as a player learns it by feel.
 */
async function lineUp(page, me, target) {
  const perPx = Math.PI / 3 / page.viewportSize().height;
  let power = 0.5;
  let [lo, hi] = [0, 1];
  let lifted = 0;
  await setPower(page, power);
  await drag(page, 0, -(0.35 / perPx));
  let best = null;
  for (let i = 0; i < 30; i++) {
    const hit = await landing(page);
    if (hit?.names.includes(target.name)) return { ok: true, steps: i, miss: flat(hit, target) };
    if (hit) {
      const side = wrap(yaw(me, hit) - yaw(me, target));
      const short = flat(me, target) - flat(me, hit);
      best = { side, short };
      if (Math.abs(side) > 0.035) {
        await drag(page, -side / perPx, 0);
        continue;
      }
      if (short > 0) lo = power;
      else hi = power;
    } else hi = power;
    if (hi - lo < 0.02 || (lo > 0.97 && lifted < 4)) {
      lifted++;
      await drag(page, 0, -(0.14 / perPx));
      [lo, hi] = [0, 1];
    }
    power = Math.round(((lo + hi) / 2) * 100) / 100;
    await setPower(page, power);
  }
  return { ok: false, steps: 30, best };
}

async function join_(browser, base, code, name, index, errors) {
  const ctx = await browser.newContext({
    ...devices['Pixel 7'],
    viewport: LAND,
    deviceScaleFactor: 1,
    reducedMotion: 'reduce',
  });
  const page = await ctx.newPage();
  const frames = watch(page, name, errors);
  await page.goto(`${base}/?room=${code}`);
  await page.fill('#name', name);
  await page.fill('#room', code);
  await page.click('form.join button[type=submit]');
  await page.waitForSelector('.lobby button.ready');
  await page.click(`.lobby .colours button.pick:not([disabled]) >> nth=${index}`);
  await page.click('.lobby button.ready');
  return { page, frames, name };
}

async function setting(page, key, value) {
  const box = page.locator(`.lobby [data-key="${key}"]`);
  const el = (await box.count()) ? box : page.locator(`.lobby .settings input.${key}`);
  if ((await el.evaluate((e) => e.tagName)) === 'SELECT') {
    await el.selectOption(value, { force: true });
  } else {
    await el.fill(value, { force: true });
    await el.dispatchEvent('change');
  }
  await page.waitForTimeout(150);
}

/** The phone whose turn it is, once its controls are up. */
const onTurn = (phones) =>
  until(
    'my turn',
    async () => {
      for (const p of phones) if (await p.page.locator('.ctl.mine:not(.retreat)').count()) return p;
      return null;
    },
    180000,
  );

async function endTurn(page) {
  await page.click('.ctl-end');
  await page.click('.ctl-end.arm');
  await page.waitForSelector('.ctl.mine', { state: 'detached', timeout: 60000 }).catch(() => {});
}

async function ensureAim(page) {
  if (!(await page.locator('.ctl.aiming').count())) await page.click('.ctl-aimbtn');
  await page.waitForSelector('.ctl-power', { state: 'visible' });
}

/** Switching weapon inside aim mode keeps aim mode, and dragging still aims. */
async function checkSwitch(page) {
  await ensureAim(page);
  await page.click('.ctl-wbtn');
  await page.click('.ctl-sheet.open button.ctl-tile:not([disabled]) >> nth=1');
  if (!(await page.locator('.ctl.aiming').count())) fail('weapon switch left aim mode');
  const before = await landing(page);
  await drag(page, 120, -20);
  const after = await landing(page);
  if (before && after && Math.hypot(after.x - before.x, after.z - before.z) < 0.5) {
    fail('dragging after a weapon switch did not move the aim');
  }
  await page.click('.ctl-wbtn');
  await page.click('.ctl-sheet.open button.ctl-tile:not([disabled]) >> nth=0');
  step('weapon switch keeps aim mode');
}

/** One attempt at a wanted range: up to two shots by whoever is up, at the best-placed enemy. */
async function attempt(phones, want, map, tried) {
  for (let turn = 0; turn < 10; turn++) {
    const p = await onTurn(phones);
    const { snails, activeId } = world(p.frames);
    const me = snails.find((s) => s.id === activeId);
    const enemies = snails
      .filter((s) => s.team !== me.team && s.hp > 0)
      .sort((a, b) => flat(me, a) - flat(me, b));
    const fits = (s) => Math.abs(flat(me, s) - want) < want * 0.3 && !tried.has(s.id);
    const target = enemies
      .filter(fits)
      .sort((a, b) => Math.abs(flat(me, a) - want) - Math.abs(flat(me, b) - want))[0];
    if (!target) {
      await endTurn(p.page);
      continue;
    }
    const range = flat(me, target);
    await ensureAim(p.page);
    for (let k = 0; k <= enemies.indexOf(target); k++) await p.page.click('.ctl-next');
    const found = await lineUp(p.page, me, target);
    if (turn === 0 || found.ok) await shot(p.page, `${map}-${want}m-aim`);
    if (!found.ok) {
      step(
        `${map} ${want}m: no line on ${target.name} at ${range.toFixed(1)}m ${JSON.stringify(found.best)}`,
      );
      tried.add(target.id);
      await endTurn(p.page);
      continue;
    }
    const seen = p.frames.length;
    await p.page.click('.ctl-fire');
    const damaged = await until(
      'shot resolves',
      () => {
        const events = p.frames
          .slice(seen)
          .filter((m) => m.type === 'eventBatch')
          .flatMap((m) => m.events);
        if (events.some((e) => e.type === 'snailDamaged' && e.snailId === target.id)) return 'hit';
        return events.some((e) => e.type === 'explosion') ? 'miss' : null;
      },
      60000,
    );
    step(
      `${map} ${want}m: ${damaged} on ${target.name} at ${range.toFixed(1)}m after ${found.steps} adjustments`,
    );
    return damaged === 'hit';
  }
  step(`${map} ${want}m: nobody at that range`);
  return null;
}

async function playMap(browser, base, map, errors) {
  const tvContext = await browser.newContext({ viewport: { width: 640, height: 360 } });
  const tv = await tvContext.newPage();
  await tv.goto(`${base}/display/`);
  const code = (
    await until('code', () =>
      tv
        .locator('.lobby .code')
        .first()
        .textContent({ timeout: 500 })
        .catch(() => ''),
    )
  ).trim();
  const phones = [];
  for (const [i, name] of ['Ann', 'Bob'].entries()) {
    phones.push(await join_(browser, base, code, name, i, errors));
  }
  const host = phones[0].page;
  for (const [key, value] of Object.entries({
    mapStyle: map,
    mapSize: 'medium',
    snails: '6',
    startingHealth: '150',
    turn: '120',
    wind: 'low',
    suddenDeathRound: 'off',
  })) {
    await setting(host, key, value);
  }
  await until('start', () => host.locator('.lobby .start:not([disabled])').count());
  step(await host.evaluate(() => JSON.stringify({
    turn: document.querySelector('.settings .turn').value,
    snails: document.querySelector('.settings .snails').value,
    status: document.querySelector('.lobby .status').textContent,
  })));
  const lobby = phones[0].frames.findLast((m) => m.type === 'lobbyState');
  step(JSON.stringify(lobby.settings));
  await host.click('.lobby .start');
  await tvContext.close();
  const first = await onTurn(phones);
  const st = first.frames.findLast((m) => m.type === 'matchStarted').settings;
  step(`settings turn=${st.turnTimeSeconds} snails=${st.snailsPerTeam} hp=${st.startingHealth}`);
  await first.page.click('.ctl-aimbtn');
  await first.page.waitForTimeout(1500);
  await shot(first.page, `${map}-aim-landscape`);
  await first.page.setViewportSize({ width: 390, height: 844 });
  await first.page.waitForTimeout(1500);
  await shot(first.page, `${map}-aim-portrait`);
  await first.page.setViewportSize(LAND);
  await checkSwitch(first.page);
  await first.page.click('.ctl-aimbtn');
  const results = [];
  for (const want of DISTANCES) {
    const tried = new Set();
    let hit = await attempt(phones, want, map, tried);
    if (hit === false) hit = await attempt(phones, want, map, tried);
    results.push([map, want, hit]);
  }
  for (const p of phones) await p.page.context().close();
  return results;
}

const { server, base } = await startServer();
const browser = await chromium.launch({ args: GL });
const errors = [];
const results = [];
try {
  for (const map of MAPS) results.push(...(await playMap(browser, base, map, errors)));
  console.table(results);
  if (errors.length) fail(errors.slice(0, 5).join('\n'));
  if (results.some(([, , hit]) => hit === false)) fail('missed within two shots');
  step('aim: PASS');
} catch (e) {
  console.log('FAIL', String(e.stack).slice(0, 900));
  process.exitCode = 1;
} finally {
  await browser.close();
  server.kill();
}
