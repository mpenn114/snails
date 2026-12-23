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

/** A drag on the free screen, sent inside the page (software GL makes mouse calls crawl). */
const drag = (page, dx, dy) =>
  page.evaluate(
    async ([x, y]) => {
      const el = document.querySelector('.ctl-aim');
      el.setPointerCapture = () => {};
      const send = (type, k) =>
        el.dispatchEvent(
          new PointerEvent(type, {
            pointerId: 7,
            bubbles: true,
            clientX: 380 + x * k,
            clientY: 170 + y * k,
          }),
        );
      send('pointerdown', 0);
      for (let i = 1; i <= 6; i++) {
        await new Promise((res) => setTimeout(res, 40));
        send('pointermove', i / 6);
      }
      send('pointerup', 1);
    },
    [dx, dy],
  );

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
  await drag(page, 0, -90);
  for (const [aid, done] of Object.entries(AIDS)) {
    research.done = done;
    await page.waitForTimeout(1500);
    const landing = await page.locator('.ctl-land.on').count();
    if (landing !== (aid === 'oracle' ? 1 : 0)) fail(`${map} ${aid}: landing cam ${landing}`);
    await views(page, `${map}-${aid}`);
  }
  research.done = AIDS.none;
  await page.click('.ctl-wbtn');
  await page.click('.ctl-sheet.open button.ctl-tile:not([disabled]) >> nth=1');
  if (!(await page.locator('.ctl.aiming').count())) fail('weapon switch left aim mode');
  await page.click('.ctl-wbtn');
  await page.click('.ctl-sheet.open button.ctl-tile:not([disabled]) >> nth=0');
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
