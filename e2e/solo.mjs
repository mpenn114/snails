// End-to-end solo play: title screen -> "Play on this computer" -> real turns against a CPU with
// keyboard and mouse, then rematch and quit. No phones. Usage: pnpm build && pnpm e2e:solo
// (set E2E_SHOTS=<dir> to save screenshots).
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium, fail, startServer, step, until, watch } from './lib.mjs';

const shots = process.env.E2E_SHOTS ? resolve(process.env.E2E_SHOTS) : null;
if (shots) mkdirSync(shots, { recursive: true });
const TURNS = 3;
const errors = [];
let browser;
const { server, base } = await startServer();

const shot = async (page, name) => {
  if (shots) await page.screenshot({ path: join(shots, `${name}.png`), timeout: 180000 });
};
const events = (frames, type) =>
  frames.flatMap((m) => (m.type === 'eventBatch' ? m.events.filter((e) => e.type === type) : []));
const sentCount = (frames, type) => frames.sent.filter((m) => m.type === type).length;
const myTurn = (page) =>
  until('the local player gets a turn', () => page.locator('.lh-weapons').count(), 120000);

/** Charges a short lob with the keyboard or by holding the mouse button still on the 3D view. */
async function shoot(page, withMouse) {
  if (withMouse) {
    await page.mouse.move(640, 250);
    await page.mouse.down();
    await page.waitForTimeout(700);
    await page.mouse.up();
  } else {
    await page.keyboard.down('KeyF');
    await page.waitForTimeout(500);
    await page.keyboard.up('KeyF');
  }
}

try {
  browser = await chromium.launch({
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  const frames = watch(page, 'display', errors);
  await page.goto(`${base}/display/?tier=low`);
  await page.waitForSelector('.solo-btn', { timeout: 60000 });
  await shot(page, 'solo-title');
  await page.click('.solo-btn');
  await page.waitForSelector('.s-card');
  await page.click('[data-act="difficulty"][data-v="rookie"]');
  await page.click('[data-act="map"][data-v="island"]');
  await shot(page, 'solo-setup');
  await page.click('.s-start');
  await myTurn(page);
  step('match started against a CPU');

  for (let turn = 0; turn < TURNS; turn++) {
    await myTurn(page);
    await page.waitForTimeout(800);
    const fired = events(frames, 'projectileFired').length;
    const fires = sentCount(frames, 'fire');
    // Crawl, aim with a mouse drag and pick the first weapon again with its number key.
    await page.keyboard.down('KeyD');
    await page.waitForTimeout(200);
    await page.keyboard.up('KeyD');
    await page.mouse.move(640, 300);
    await page.mouse.down();
    await page.mouse.move(650, 270, { steps: 5 });
    await page.mouse.up();
    await page.keyboard.press('Digit1');
    if (turn === 0) await shot(page, 'solo-turn');
    await shoot(page, turn % 2 === 1);
    await until('fire sent', () => sentCount(frames, 'fire') > fires, 20000);
    await until(
      'projectile fired by the server',
      () => events(frames, 'projectileFired').length > fired,
      30000,
    );
    step(`turn ${turn + 1}: shot fired (${turn % 2 === 1 ? 'mouse' : 'keyboard'})`);
    await until(
      'controls leave after the shot',
      async () => !(await page.locator('.lh-weapons').count()),
      60000,
    );
  }
  for (const type of ['move', 'aim'])
    if (!sentCount(frames, type)) fail(`no ${type} intent was sent`);

  await myTurn(page);
  const starts = frames.filter((m) => m.type === 'matchStarted').length;
  await page.keyboard.press('Escape');
  await shot(page, 'solo-menu');
  await page.click('.lh-modal [data-act="rematch"]');
  await until(
    'rematch starts a new match',
    () => frames.filter((m) => m.type === 'matchStarted').length > starts,
  );
  step('rematch from the pause menu');
  await myTurn(page);
  await page.keyboard.press('Escape');
  await page.click('.lh-modal [data-act="quit"]');
  await page.waitForSelector('.solo-btn', { state: 'visible', timeout: 30000 });
  await until('the room is empty again', () => {
    const last = frames.filter((m) => m.type === 'lobbyState').at(-1);
    return last?.phase === 'lobby' && !last.players.some((p) => p.role === 'controller' && !p.cpu);
  });
  step('back on the title screen');

  if (errors.length) fail(`uncaught page errors:\n${errors.join('\n')}`);
  step('PASS');
} catch (e) {
  console.error(`[e2e] FAIL: ${e.message}`);
  process.exitCode = 1;
} finally {
  await browser?.close();
  server.kill();
}
