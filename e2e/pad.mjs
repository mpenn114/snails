// End-to-end gamepad play with a stubbed pad: title -> setup -> start -> fire -> pause -> quit,
// with no mouse or keyboard. Usage: pnpm build && pnpm e2e:pad
import { chromium, fail, startServer, step, until, watch } from './lib.mjs';

const errors = [];
let browser;
const { server, base } = await startServer();

/** Waits until the page has drawn `n` more frames (software GL can take over a second for one). */
const drawn = (page, n = 3) =>
  page.evaluate(async (count) => {
    for (let i = 0; i < count; i++) await new Promise((r) => requestAnimationFrame(r));
  }, n);

/** Holds a pad button for `ms` and at least three frames, since the app polls once per frame. */
async function press(page, button, ms = 500) {
  await page.evaluate((b) => window.__pad.add(b), button);
  await Promise.all([page.waitForTimeout(ms), drawn(page)]);
  await page.evaluate((b) => window.__pad.delete(b), button);
  await Promise.all([page.waitForTimeout(500), drawn(page)]);
}
const focused = (page) =>
  page.evaluate(() => {
    const e = document.activeElement;
    return `${e?.className ?? ''} ${e?.dataset?.act ?? ''}`;
  });
/** D-pad down until the focused element matches. */
async function focusOn(page, part) {
  for (let i = 0; i < 40; i++) {
    if ((await focused(page)).includes(part)) return;
    await press(page, 13, 250);
  }
  fail(`the pad never reached ${part}`);
}

try {
  browser = await chromium.launch({
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.addInitScript(() => {
    const down = new Set();
    window.__pad = down;
    const buttons = () => Array.from({ length: 17 }, (_, i) => ({ pressed: down.has(i) }));
    navigator.getGamepads = () => [{ buttons: buttons(), axes: [0, 0, 0, 0] }];
  });
  const page = await ctx.newPage();
  const frames = watch(page, 'display', errors);
  await page.goto(`${base}/display/?tier=low`);
  await page.waitForSelector('.solo-btn', { timeout: 60000 });
  await focusOn(page, 'solo-btn');
  await press(page, 0);
  await page.waitForSelector('.s-card', { timeout: 60000 });
  await focusOn(page, 's-start');
  await press(page, 0);
  await page.waitForSelector('.lh-weapons', { timeout: 180000 });
  step('match started from the pad');
  await press(page, 6, 900);
  await press(page, 2, 900);
  await until(
    'the pad shot is fired',
    () =>
      frames.some(
        (m) => m.type === 'eventBatch' && m.events.some((e) => e.type === 'projectileFired'),
      ),
    60000,
  );
  step('fired with the pad button');
  await press(page, 9);
  await page.waitForSelector('.lh-modal', { timeout: 60000 });
  await focusOn(page, 'quit');
  await press(page, 0);
  await page.waitForSelector('.solo-btn', { state: 'visible', timeout: 60000 });
  step('paused and quit to the title');
  if (errors.length) fail(`uncaught page errors:\n${errors.join('\n')}`);
  step('PASS');
} catch (e) {
  console.error(`[e2e] FAIL: ${e.message}`);
  process.exitCode = 1;
} finally {
  await browser?.close();
  server.kill();
}
