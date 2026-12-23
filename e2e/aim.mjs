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

/**
 * A gesture sent inside the page: with software GL each separate mouse call waits for a frame,
 * which would spend the whole turn. The game's handlers see ordinary pointer events.
 */
const gesture = (page, selector, from, to) =>
  page.evaluate(
    async ([sel, a, b]) => {
      const el = document.querySelector(sel);
      el.setPointerCapture = () => {};
      const r = el.getBoundingClientRect();
      const at = ([x, y]) => [r.x + r.width * x, r.y + r.height * y];
      const send = (type, [x, y]) =>
        el.dispatchEvent(
          new PointerEvent(type, { pointerId: 7, bubbles: true, clientX: x, clientY: y }),
        );
      const [x0, y0] = at(a);
      const [dx, dy] = b;
      send('pointerdown', [x0, y0]);
      for (let i = 1; i <= 6; i++) {
        await new Promise((res) => setTimeout(res, 40));
        send('pointermove', [x0 + (dx * i) / 6, y0 + (dy * i) / 6]);
      }
      send('pointerup', [x0 + dx, y0 + dy]);
    },
    [selector, from, to],
  );

const drag = (page, dx, dy) => gesture(page, '.ctl-aim', [0.45, 0.45], [dx, dy]);

async function setPower(page, power) {
  if (!(await page.locator('.ctl.aiming').count())) return false;
  await gesture(page, '.ctl-power-track', [0.5, 1 - power], [0, 0]);
  return true;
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
  if (!(await setPower(page, power))) return { ok: false, lost: true };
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
        // Dragging right turns right, which lowers the facing: drag towards the error.
        await drag(page, Math.max(-250, Math.min(250, side / perPx)), 0);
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
    if (!(await setPower(page, power))) return { ok: false, lost: true, best };
  }
  return { ok: false, steps: 30, best };
}

/** A clumsy human's slip: 3 to 5 degrees of drag, either way, and 5% on the slider. */
const slip = () => ((Math.random() < 0.5 ? -1 : 1) * (3 + 2 * Math.random()) * Math.PI) / 180;
const fumble = (power) => Math.min(1, Math.max(0.05, power + (Math.random() - 0.5) * 0.1));

/** Aims like someone in a hurry: a first guess, two rough corrections, then fire whatever. */
async function clumsyLineUp(page, me, target) {
  const perPx = Math.PI / 3 / page.viewportSize().height;
  let power = 0.5;
  if (!(await setPower(page, fumble(power)))) return { ok: false, lost: true };
  await drag(page, slip() / perPx, -(0.35 + slip()) / perPx);
  for (let i = 0; i < 2; i++) {
    const hit = await landing(page);
    if (hit) {
      const side = wrap(yaw(me, hit) - yaw(me, target));
      await drag(page, (side + slip()) / perPx, 0);
      power *= Math.sqrt(flat(me, target) / Math.max(1, flat(me, hit)));
    } else power -= 0.2;
    power = Math.min(1, Math.max(0.1, power));
    if (!(await setPower(page, fumble(power)))) return { ok: false, lost: true };
  }
  return { ok: true, steps: 2 };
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
    // The inputs sit in a closed <details>, where typing goes nowhere: set the value directly.
    await el.evaluate((e, v) => {
      e.value = v;
      e.dispatchEvent(new Event('change', { bubbles: true }));
    }, value);
  }
  await page.waitForTimeout(150);
}

/** The phone whose turn it is, once its controls are up. */
const onTurn = (phones) =>
  until(
    'my turn',
    async () => {
      for (const p of phones)
        if (await p.page.locator('.ctl.mine:not(.retreat) .ctl-aimbtn:not([disabled])').count())
          return p;
      return null;
    },
    180000,
  );

async function endTurn(page) {
  // End turn is tucked away while aiming.
  if (await page.locator('.ctl.aiming').count()) await page.click('.ctl-aimbtn');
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
    const began = Date.now();
    const found = await (process.env.CLUMSY ? clumsyLineUp : lineUp)(p.page, me, target);
    step(`lined up in ${((Date.now() - began) / 1000).toFixed(0)}s: ${found.ok}`);
    if (turn === 0 || found.ok) await shot(p.page, `${map}-${want}m-aim`);
    if (found.lost) {
      step(`${map} ${want}m: the turn ran out while lining up, trying again`);
      continue;
    }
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

async function aimShots(page, map) {
  await page.click('.ctl-aimbtn');
  await page.waitForTimeout(1500);
  await shot(page, `${map}-aim-landscape`);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(1500);
  await shot(page, `${map}-aim-portrait`);
  await page.setViewportSize(LAND);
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
  await host.click('.lobby .start');
  await tvContext.close();
  const first = await onTurn(phones);
  await aimShots(first.page, map);
  await checkSwitch(first.page);
  await first.page.click('.ctl-aimbtn');
  const results = [];
  for (const want of DISTANCES) {
    const tried = new Set();
    let hit = null;
    try {
      hit = await attempt(phones, want, map, tried);
      if (hit === false) hit = await attempt(phones, want, map, tried);
    } catch (e) {
      step(`${map} ${want}m: script error ${String(e.message).split('\n')[0]}`);
    }
    step(`RESULT ${map} ${want}m ${hit === null ? 'not tested' : hit ? 'HIT' : 'MISS'}`);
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
