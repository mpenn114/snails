// End-to-end solo trials: title -> Trials -> play the first trial with the keyboard, then the
// daily challenge, the result panel, retry and back. Usage: pnpm build && pnpm e2e:trials
// (set E2E_SHOTS=<dir> to save screenshots; E2E_VIEWPORT=1920x1080 to change the size).
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium, fail, startServer, step, until, watch } from './lib.mjs';

const shots = process.env.E2E_SHOTS ? resolve(process.env.E2E_SHOTS) : null;
if (shots) mkdirSync(shots, { recursive: true });
const [width, height] = (process.env.E2E_VIEWPORT ?? '1280x720').split('x').map(Number);
const errors = [];
let browser;
const { server, base } = await startServer();
const slow = { timeout: 120000, noWaitAfter: true };

const shot = async (page, name) => {
  if (shots) await page.screenshot({ path: join(shots, `${name}.png`), timeout: 180000 });
};
const count = (frames, type) => frames.filter((m) => m.type === type).length;

try {
  browser = await chromium.launch({
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  const ctx = await browser.newContext({ viewport: { width, height } });
  const page = await ctx.newPage();
  const frames = watch(page, 'display', errors);
  // Lets the test hand the page a verdict without having to win the trial by skill.
  const sockets = [];
  await page.routeWebSocket(/\/ws/, (ws) => {
    const upstream = ws.connectToServer();
    sockets.push(ws);
    ws.onMessage((m) => upstream.send(m));
    upstream.onMessage((m) => ws.send(m));
  });
  await page.goto(`${base}/display/?tier=low`);
  await page.waitForSelector('.trials-btn', { timeout: 60000 });
  await shot(page, 'trials-title');
  await page.click('.trials-btn', slow);
  await page.waitForSelector('.t-screen', { timeout: 60000 });
  if (!(await page.locator('.t-card[disabled]').count())) fail('later trials should be locked');
  await shot(page, 'trials-select');
  await page.click('[data-act="play"]', slow);
  await page.waitForSelector('.lh-weapons', { timeout: 180000 });
  await page.waitForSelector('.t-track', { timeout: 60000 });
  // The weapon bar shows during the turn intro too; the countdown only once the snail can act.
  await page.waitForSelector('.lh-time', { timeout: 60000 });
  step('first trial started');
  await shot(page, 'trials-play');
  await page.keyboard.down('KeyF');
  await page.waitForTimeout(500);
  await page.keyboard.up('KeyF');
  await until(
    'the tracker counts the shot',
    async () => /Shots 1|Turn/.test(await page.locator('.t-track').innerText()),
    60000,
  );
  step('shot fired and tracked');

  // The page holds one socket for the TV and one for the player; tell both the trial is won.
  const last = frames.filter((m) => m.type === 'trialState').at(-1);
  if (!last) fail('no trialState received');
  const verdict = JSON.stringify({ ...last, status: 'won', stars: 3, shots: 1, targetsLeft: 0 });
  for (const ws of sockets) ws.send(verdict);
  await page.waitForSelector('.t-result', { timeout: 60000 });
  await shot(page, 'trials-won');
  const saved = await page.evaluate(() => localStorage.getItem('snails.trials.v1'));
  if (!saved?.includes('"stars":3')) fail(`progress not saved: ${saved}`);
  step('win panel shown and progress saved');

  let started = count(frames, 'matchStarted');
  await page.click('.t-result [data-act="next"]', slow);
  await until('next trial starts', () => count(frames, 'matchStarted') > started, 120000);
  step('next trial');
  await page.waitForSelector('.lh-weapons', { timeout: 180000 });
  await page.keyboard.press('Escape');
  await shot(page, 'trials-pause');
  started = count(frames, 'matchStarted');
  await page.click('.lh-modal [data-act="rematch"]', slow);
  await until('restart', () => count(frames, 'matchStarted') > started, 120000);
  step('restart from the pause menu');
  await page.waitForSelector('.lh-weapons', { timeout: 180000 });
  await page.keyboard.press('Escape');
  await page.click('.lh-modal [data-act="quit"]', slow);
  await page.waitForSelector('.trials-btn', { state: 'visible', timeout: 60000 });

  await page.click('.trials-btn', slow);
  await page.click('.t-daily', slow);
  await shot(page, 'trials-daily');
  started = count(frames, 'matchStarted');
  await page.click('[data-act="play"]', slow);
  await until('daily starts', () => count(frames, 'matchStarted') > started, 120000);
  const trial = frames.filter((m) => m.type === 'matchStarted').at(-1).trial;
  if (!trial?.id.startsWith('daily-')) fail(`expected the daily trial, got ${trial?.id}`);
  step('daily challenge started');

  if (errors.length) fail(`uncaught page errors:\n${errors.join('\n')}`);
  step('PASS');
} catch (e) {
  console.error(`[e2e] FAIL: ${e.message}`);
  process.exitCode = 1;
} finally {
  await browser?.close();
  server.kill();
}
