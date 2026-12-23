// The phone's aim view: from the snail's eyes, nothing but crosshair, power meter and wind until
// research earns more. Checks that on three maps and takes the screenshots (none / Optics /
// Oracle, held sideways and upright). Research is faked in the snapshots this phone receives.
// Run after `pnpm build`: `NODE_PATH=$(npm root -g) node e2e/aim.mjs` (MAPS=island SHOTS_DIR=out).
// Hit rates for an unaided human: `node e2e/aim-odds.mjs`.
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium, devices, fail, startServer, step, until, watch } from './lib.mjs';

const out = resolve(process.env.SHOTS_DIR ?? 'shots-out/aim');
mkdirSync(out, { recursive: true });
const MAPS = (process.env.MAPS ?? 'island,canyon,highlands').split(',');
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const LAND = { width: 844, height: 390 };
const AIDS = {
  none: [],
  optics: ['eye-stalk-optics'],
  oracle: ['eye-stalk-optics', 'great-spiral-oracle'],
};

const shot = (page, name) => page.screenshot({ path: join(out, `${name}.png`), timeout: 180000 });

async function join_(browser, base, code, name, index, errors, research) {
  const ctx = await browser.newContext({
    ...devices['Pixel 7'],
    viewport: LAND,
    deviceScaleFactor: 1,
    reducedMotion: 'reduce',
  });
  const page = await ctx.newPage();
  await page.routeWebSocket(/./, (socket) => {
    const server = socket.connectToServer();
    server.onMessage((data) => {
      const m = typeof data === 'string' ? JSON.parse(data) : null;
      if (m?.type !== 'snapshot' || !m.teams) return socket.send(data);
      for (const team of m.teams) team.researched = research.done;
      socket.send(JSON.stringify(m));
    });
  });
  const frames = watch(page, name, errors);
  page.on('websocket', (ws) =>
    ws.on('framesent', (f) => {
      const m = JSON.parse(String(f.payload));
      if (m.type === 'aim' && m.facing !== undefined) frames.sentYaw = m.facing;
    }),
  );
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

const onTurn = (phones) =>
  until(
    'my turn',
    async () => {
      for (const p of phones)
        if (await p.page.locator('.ctl.mine .ctl-aimbtn:not([disabled])').count()) return p;
      return null;
    },
    180000,
  );

/** Where the snails are, as this phone has been told. */
function world(frames) {
  const start = frames.findLast((m) => m.type === 'matchStarted');
  const snap = frames.findLast((m) => m.type === 'snapshot');
  const at = new Map(
    snap.snails.map((s) => [s[0], { x: s[1] / 1000, y: s[2] / 1000, z: s[3] / 1000 }]),
  );
  const snails = start.teams.flatMap((t) =>
    t.snails.map((s) => ({ ...s, team: t.id, ...at.get(s.id) })),
  );
  return { snails, activeId: snap.turn[1] };
}

/**
 * Turns to the enemy nearest to `want` metres with "Next target", then nudges the crosshair up
 * to the flat throw that would carry there: what a player lines up, without any aid.
 */
async function layOn(page, frames, want) {
  const { snails, activeId } = world(frames);
  const me = snails.find((s) => s.id === activeId);
  const flat = (s) => Math.hypot(s.x - me.x, s.z - me.z);
  const enemies = snails.filter((s) => s.team !== me.team).sort((a, b) => flat(a) - flat(b));
  const gap = (s) => Math.abs(flat(s) - want);
  const target = [...enemies].sort((a, b) => gap(a) - gap(b))[0];
  // Leaving and re-entering aim mode starts from 8 degrees; "Next target" starts from the nearest.
  await page.click('.ctl-wbtn');
  await page.click('.ctl-sheet.open button.ctl-tile:not([disabled]) >> nth=0');
  for (let k = 0; k <= enemies.length; k++) {
    await page.click('.ctl-next');
    const d = flat(target);
    const yaw = Math.atan2(-(target.z - me.z), target.x - me.x);
    const aimed = frames.sentYaw;
    if (aimed !== undefined && Math.abs(Math.sin((aimed - yaw) / 2)) < 0.01)
      return { d, me, target };
    await page.waitForTimeout(250);
  }
  fail(`could not turn to ${target.name}`);
}

/** The flat launch angle (radians) for `d` metres and `climb` up at `power`. */
function flatAngle(d, climb, power) {
  const v2 = (3 + 17 * power) ** 2;
  const root = v2 * v2 - 9.81 * (9.81 * d * d + 2 * climb * v2);
  return root < 0 ? Math.PI / 4 : Math.atan((v2 - Math.sqrt(root)) / (9.81 * d));
}

/** Sets the slider and nudges the elevation from the 8 degree start to `angle`. */
const lay = (page, power, angle) =>
  page.evaluate(
    ([p, a]) => {
      const track = document.querySelector('.ctl-power-track');
      const r = track.getBoundingClientRect();
      const at = { pointerId: 8, bubbles: true, clientX: r.x, clientY: r.y + r.height * (1 - p) };
      const slider = document.querySelector('.ctl-power');
      slider.setPointerCapture = () => {};
      slider.dispatchEvent(new PointerEvent('pointerdown', at));
      slider.dispatchEvent(new PointerEvent('pointerup', at));
      const steps = Math.round((a - (8 * Math.PI) / 180) / (Math.PI / 360));
      const arrow = document.querySelector(`.ctl-nudge [data-n=${steps > 0 ? 'up' : 'down'}]`);
      for (let i = 0; i < Math.abs(steps); i++) arrow.click();
    },
    [power, angle],
  );

async function distanceShots(page, frames, map) {
  for (const want of [10, 20, 35]) {
    const { d, me, target } = await layOn(page, frames, want);
    const power = d > 24 ? 1 : 0.8;
    await lay(page, power, flatAngle(d, target.y - me.y, power));
    step(`${map} ${want}m: crosshair on a throw at ${target.name}, ${d.toFixed(1)} m`);
    await views(page, `${map}-at${want}m`);
  }
}

async function views(page, name) {
  await page.waitForTimeout(2500);
  await shot(page, `${name}-landscape`);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(2500);
  await shot(page, `${name}-portrait`);
  await page.setViewportSize(LAND);
  await page.waitForTimeout(500);
}

/** The room code the TV shows once its lobby is up (slow with software GL). */
const roomCode = async (tv) =>
  (
    await until(
      'code',
      () =>
        tv
          .locator('.lobby .code')
          .first()
          .textContent({ timeout: 500 })
          .catch(() => ''),
      90000,
    )
  ).trim();

/** Rock at point blank (the ground at your feet): red crosshair, and Fire refuses. */
async function blockedShot(page, frames, map) {
  const nudge = (dir, times) =>
    page.evaluate(
      ([d, n]) => {
        for (let i = 0; i < n; i++) document.querySelector(`.ctl-nudge [data-n=${d}]`).click();
      },
      [dir, times],
    );
  await nudge('down', 180);
  await page.waitForSelector('.ctl.blocked', { timeout: 30000 });
  await views(page, `${map}-blocked`);
  const before = frames.length;
  await page.click('.ctl-fire');
  await page.waitForTimeout(3000);
  const left = frames
    .slice(before)
    .some((m) => m.type === 'eventBatch' && m.events.some((e) => e.type === 'projectileFired'));
  if (left || !(await page.locator('.ctl-fire.refused').count())) fail('blocked shot was fired');
  await nudge('up', 200);
  await nudge('down', 80);
  await page.waitForSelector('.ctl.blocked', { state: 'detached', timeout: 30000 });
}

async function playMap(browser, base, map, errors) {
  const tvContext = await browser.newContext({ viewport: { width: 640, height: 360 } });
  const tv = await tvContext.newPage();
  await tv.goto(`${base}/display/`);
  const code = await roomCode(tv);
  const research = { done: AIDS.none };
  const phones = [];
  for (const [i, name] of ['Ann', 'Bob'].entries()) {
    phones.push(await join_(browser, base, code, name, i, errors, research));
  }
  const host = phones[0].page;
  for (const [key, value] of Object.entries({
    mapStyle: map,
    mapSize: 'medium',
    snails: '6',
    turn: '120',
    wind: 'low',
  })) {
    await setting(host, key, value);
  }
  await until('start', () => host.locator('.lobby .start:not([disabled])').count());
  await host.click('.lobby .start');
  await tvContext.close();
  const { page, frames } = await onTurn(phones);
  await page.click('.ctl-aimbtn');
  await page.click('.ctl-next');
  for (const [aid, done] of Object.entries(AIDS)) {
    research.done = done;
    await page.waitForTimeout(1500);
    const landing = await page.locator('.ctl-land.on').count();
    if (landing !== (aid === 'oracle' ? 1 : 0)) fail(`${map} ${aid}: landing cam ${landing}`);
    await views(page, `${map}-${aid}`);
  }
  research.done = AIDS.none;
  await distanceShots(page, frames, map);
  await page.click('.ctl-wbtn');
  await page.click('.ctl-sheet.open button.ctl-tile:not([disabled]) >> nth=1');
  if (!(await page.locator('.ctl.aiming').count())) fail('weapon switch left aim mode');
  await page.click('.ctl-wbtn');
  await page.click('.ctl-sheet.open button.ctl-tile:not([disabled]) >> nth=0');
  await blockedShot(page, frames, map);
  const seen = frames.length;
  await page.click('.ctl-fire');
  await until(
    'the shot leaves',
    () =>
      frames
        .slice(seen)
        .some((m) => m.type === 'eventBatch' && m.events.some((e) => e.type === 'projectileFired')),
    60000,
  );
  step(`${map}: aim view OK`);
  for (const p of phones) await p.page.context().close();
}

const browser = await chromium.launch({ args: GL });
const errors = [];
try {
  for (const map of MAPS) {
    const { server, base } = await startServer();
    try {
      await playMap(browser, base, map, errors);
    } finally {
      server.kill();
    }
  }
  if (errors.length) fail(errors.slice(0, 5).join('\n'));
  step('aim: PASS');
} catch (e) {
  console.log('FAIL', String(e.stack).slice(0, 900));
  process.exitCode = 1;
} finally {
  await browser.close();
}
