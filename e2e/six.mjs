// Six phones: join, take one turn each, lose a phone and get it back.
// Usage: pnpm build && node e2e/six.mjs   (E2E_SHOTS=<dir> saves screenshots)
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium, fail, has, startServer, step, tapFire, teamOf, until, watch } from './lib.mjs';

const PLAYERS = ['Ann', 'Bob', 'Cat', 'Dev', 'Eve', 'Fay'];
const shots = process.env.E2E_SHOTS ? resolve(process.env.E2E_SHOTS) : null;
if (shots) mkdirSync(shots, { recursive: true });
const SMALL = { width: 640, height: 360 };
const shot = async (page, name) => {
  if (shots) await page.screenshot({ path: join(shots, `${name}.png`), timeout: 180000 });
};
/** The TV is played small (it renders in software here) and photographed at full size. */
const tvShot = async (tv, name) => {
  if (!shots) return;
  await tv.setViewportSize({ width: 1920, height: 1080 });
  await tv.waitForTimeout(8000);
  await shot(tv, name);
  await tv.setViewportSize(SMALL);
};
const slow = { timeout: 120000 };

const { server, base } = await startServer();
const errors = [];
let browser;
try {
  browser = await chromium.launch({
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  const tvCtx = await browser.newContext({ viewport: SMALL });
  const tv = await tvCtx.newPage();
  const tvFrames = watch(tv, 'display', errors);
  await tv.goto(`${base}/display/?tier=low`);
  const roomCode = () =>
    tv
      .locator('.lobby .code')
      .textContent({ timeout: 500 })
      .catch(() => '');
  const code = (await until('room code', roomCode, 60000)).trim();

  const phones = [];
  for (const name of PLAYERS) {
    const ctx = await browser.newContext({
      viewport: { width: 320, height: 568 },
      reducedMotion: 'reduce',
      hasTouch: true,
      isMobile: true,
      deviceScaleFactor: 1,
    });
    const page = await ctx.newPage();
    const frames = watch(page, name, errors);
    await page.goto(`${base}/?room=${code}`);
    await page.fill('#name', name);
    await page.fill('#room', code);
    await page.click('form.join button[type=submit]', slow);
    await page.click('.lobby button.ready', slow);
    phones.push({ name, page, frames });
    step(`${name} joined`);
  }
  const cards = () => tv.locator('.lobby .team:not(.ghost)').count();
  await until('six cards on the TV', async () => (await cards()) === 6, 60000);
  await tvShot(tv, 'six-lobby-tv');
  await shot(phones[5].page, 'six-lobby-phone');

  const host = phones[0].page;
  await host.click('.lobby .settings summary', slow);
  // Software rendering of seven pages is slow: long turns that start on the first input.
  await host.fill('.lobby .settings input.turn', '120');
  await host.press('.lobby .settings input.turn', 'Tab');
  await host.check('.lobby .settings [data-key="lazyStart"]', slow);
  await host.click('.lobby .start:not([disabled])', slow);
  await until('match on the TV', () => has(tvFrames, 'turnStart'), 180000);

  // The phones say whose turn it is: the software-rendered TV falls far behind with six teams.
  // The first phone is the one reloaded below, and a reload hears the current turn again.
  const longest = (pick) =>
    phones
      .slice(1)
      .map((p) => p.frames.filter(pick))
      .sort((x, y) => y.length - x.length)[0];
  const turns = () => longest((m) => m.type === 'turnStart');
  const idOf = (p) => p.frames.find((m) => m.type === 'welcome')?.playerId;
  const shotsFired = () =>
    longest((m) => m.type === 'eventBatch' && m.events.some((e) => e.type === 'projectileFired'))
      .length;
  const acted = [];
  for (let n = 0; n < PLAYERS.length; n++) {
    await until(`turn ${n + 1}`, () => turns().length > n, 240000);
    const turn = turns()[n];
    const active = phones.find((p) => idOf(p) === turn.activePlayerId);
    if (!active) fail(`turn ${n + 1} belongs to nobody: ${JSON.stringify(turn)}`);
    acted.push(teamOf(turn));
    await active.page.waitForSelector('.ctl.mine', { timeout: 420000 }).catch(async (e) => {
      await shot(active.page, `six-stuck-${n + 1}`);
      const seen = active.frames.filter((m) => m.type === 'turnStart').length;
      step(`${active.name} has ${seen} turn messages`);
      throw e;
    });
    if (n === 0) {
      await shot(active.page, 'six-my-turn');
      await shot(phones.find((p) => p !== active).page, 'six-watching');
    }
    // A tap during the turn's intro is ignored, so try again until the shot leaves.
    const before = shotsFired();
    await until(
      `${active.name} shoots`,
      async () => {
        if (shotsFired() > before) return true;
        await tapFire(active.page);
        await tv.waitForTimeout(8000);
        return shotsFired() > before;
      },
      180000,
    );
    step(`turn ${n + 1}: ${active.name} (team ${teamOf(turn)}) fired`);
    if (n === 1) {
      // A phone that reloads mid-match gets its seat back.
      const gone = phones[0];
      const started = () => gone.frames.filter((m) => m.type === 'matchStarted').length;
      const count = started();
      await gone.page.reload();
      await until(`${gone.name} is back in the match`, () => started() > count, 120000);
      step(`${gone.name} reconnected`);
    }
  }
  if (new Set(acted).size !== PLAYERS.length) fail(`not every team had a turn: ${acted}`);
  await until(
    'six cards on the TV',
    async () => (await tv.locator('.board .card').count()) === 6,
    240000,
  );
  await tvShot(tv, 'six-match-tv');
  if (errors.length) fail(`uncaught page errors:\n${errors.join('\n')}`);
  step('PASS');
} catch (e) {
  console.error(`[e2e] FAIL: ${e.message}`);
  process.exitCode = 1;
} finally {
  await browser?.close();
  server.kill();
}
