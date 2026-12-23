// End-to-end smoke test: real server + display + two Pixel 7 phones play one turn.
// Usage: pnpm build && pnpm e2e   (set E2E_SHOTS=<dir> to save screenshots)
// Needs `playwright` resolvable (global install: NODE_PATH=$(npm root -g), or a local one).
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tapFire } from './lib.mjs';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const shots = process.env.E2E_SHOTS ? resolve(process.env.E2E_SHOTS) : null;
if (shots) mkdirSync(shots, { recursive: true });

const freePort = () =>
  new Promise((res, rej) => {
    const s = createServer();
    s.once('error', rej);
    s.listen(0, () => {
      const { port } = s.address();
      s.close(() => res(port));
    });
  });

const step = (m) => console.log(`[e2e] ${m}`);
const fail = (m) => {
  throw new Error(m);
};
const teamOf = (m) => m.teamId ?? m.team;

/** Collects parsed websocket frames and page errors for one page. */
function watch(page, label, errors, sent = []) {
  const frames = [];
  page.on('websocket', (ws) => {
    ws.on('framesent', (f) => {
      try {
        const m = JSON.parse(String(f.payload));
        if (['aim', 'fire', 'move'].includes(m.type)) {
          console.log(`[e2e] ${label} sent ${JSON.stringify(m)}`);
          sent.push(m);
        }
      } catch {
        /* ignore */
      }
    });
    ws.on('framereceived', (f) => {
      try {
        const m = JSON.parse(String(f.payload));
        if (m && typeof m.type === 'string') frames.push(m);
        if (m?.type === 'eventBatch')
          for (const e of m.events)
            if (['projectileFired', 'projectileExpired', 'explosion'].includes(e.type))
              console.log(`[e2e] ${label} recv ${JSON.stringify(e).slice(0, 300)}`);
      } catch {
        /* binary or non-JSON */
      }
    });
  });
  page.on('pageerror', (e) => {
    console.log(`[e2e] ${label} pageerror: ${e.message}`);
    errors.push(`${label} pageerror: ${e.message}`);
  });
  page.on('console', (m) => {
    if (m.type() === 'error') console.log(`[e2e] ${label} console.error: ${m.text()}`);
  });
  return frames;
}

async function until(label, fn, ms = 20000) {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > end) fail(`timeout: ${label}`);
    await new Promise((r) => setTimeout(r, 100));
  }
}

const has = (frames, type) => frames.some((m) => m.type === type);
const port = await freePort();
const server = spawn('node', ['dist/main.js'], {
  cwd: join(root, 'apps/server'),
  env: {
    ...process.env,
    PORT: String(port),
    SNAILS_DATA_DIR: mkdtempSync(join(tmpdir(), 'snails-e2e-')),
  },
  stdio: ['ignore', 'pipe', 'inherit'],
});
let browser;
const errors = [];
try {
  const base = `http://127.0.0.1:${port}`;
  await until('server ready', () =>
    fetch(`${base}/display/`).then(
      (r) => r.ok,
      () => false,
    ),
  );
  browser = await chromium.launch({
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });

  const dctx = await browser.newContext({ viewport: { width: 640, height: 360 } });
  const display = await dctx.newPage();
  const dFrames = watch(display, 'display', errors);
  await display.goto(`${base}/display/`);
  const code = (
    await until('room code on display', () =>
      display
        .locator('.lobby .code')
        .first()
        .textContent({ timeout: 500 })
        .catch(() => ''),
    )
  ).trim();
  step(`room ${code}`);

  const phones = [];
  for (const [i, team, name] of [
    [0, 'A', 'Ann'],
    [1, 'B', 'Bob'],
  ]) {
    const ctx = await browser.newContext({ ...devices['Pixel 7'], deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    const sentMsgs = [];
    const frames = watch(page, `phone${i + 1}`, errors, sentMsgs);
    await page.goto(`${base}/?room=${code}`);
    await page.fill('#name', name);
    await page.fill('#room', code);
    await page.click('form.join button[type=submit]');
    // Teams are auto-assigned on join (the `.teams` row is hot-seat only): check the slot chip.
    await page.waitForFunction(
      (t) => document.querySelector('.lobby .slot')?.textContent === t,
      team,
    );
    await page.click(`.lobby .colours button.pick:not([disabled]) >> nth=${i}`);
    await page.click('.lobby button.ready');
    phones.push({ page, frames, name, sent: sentMsgs });
    step(`${name} joined team ${team} and readied`);
  }

  // Lazy start: the turn timer waits for the first input, so slow software-GL pages cannot let a
  // turn expire before the test acts.
  await phones[0].page.click('.lobby .settings summary');
  await phones[0].page.check('.lobby .settings [data-key="lazyStart"]');
  // No wind: a random gale can carry even a steep lob off the map, which leaves no crater.
  await phones[0].page.selectOption('.lobby .settings [data-key="wind"]', 'off');
  await until('start enabled', () =>
    phones[0].page.locator('.lobby .start:not([disabled])').count(),
  );
  await phones[0].page.click('.lobby .start');
  step('host started match');

  await until('snapshots on display and both phones', () =>
    [dFrames, phones[0].frames, phones[1].frames].every((f) => has(f, 'snapshot')),
  );
  await until('turnStart on display', () => has(dFrames, 'turnStart'));
  const firstTurn = dFrames.find((m) => m.type === 'turnStart');
  step(`first turnStart: ${JSON.stringify(firstTurn).slice(0, 160)}`);

  const active = await until('a phone gets my-turn controls', async () => {
    for (const p of phones) if (await p.page.locator('.ctl.mine').count()) return p;
    return null;
  });
  const idle = phones.find((p) => p !== active);
  step(`active phone: ${active.name}`);
  await display.waitForTimeout(1500);
  if (shots) {
    await display.screenshot({ path: join(shots, 'display-match.png') });
    await active.page.screenshot({ path: join(shots, 'phone-my-turn.png') });
    await idle.page.screenshot({ path: join(shots, 'phone-waiting.png') });
  }

  const startTeam = teamOf(firstTurn);
  const mark = dFrames.length;
  const pg = active.page;

  // Pointer events dispatched on the real controls (software GL makes mouse-driven drags slow).
  const drag = (sel, dx, dy) =>
    pg.evaluate(
      async ([s, x, y]) => {
        const el = document.querySelector(s);
        el.setPointerCapture = () => {}; // synthetic pointers cannot be captured
        const r = el.getBoundingClientRect();
        const cx = r.x + r.width / 2;
        const cy = r.y + r.height / 2;
        const ev = (type, px, py) =>
          el.dispatchEvent(
            new PointerEvent(type, { pointerId: 7, bubbles: true, clientX: px, clientY: py }),
          );
        ev('pointerdown', cx, cy);
        ev('pointermove', cx + x, cy + y);
        await new Promise((res) => setTimeout(res, 300));
        ev('pointermove', cx + x, cy + y + 1);
        await new Promise((res) => setTimeout(res, 100));
        ev('pointerup', cx + x, cy + y);
      },
      [sel, dx, dy],
    );
  await drag('.ctl-stick', 0, -40);
  // Aim mapping is camera-relative: in the follow view (camera behind the snail) dragging up is
  // steeper. A steep lob lands on the island at any power, so a stalled page that overcharges
  // cannot throw the shot into the sea (which makes no explosion or crater).
  const lastAim = () => active.sent.filter((m) => m.type === 'aim').at(-1);
  await pg.evaluate(() => document.querySelector('.ctl-aimbtn').click());
  // One swipe raises the snail's-eye aim by roughly 30 degrees, so swipe until it is a real lob.
  for (let i = 0; i < 6 && !(lastAim()?.angle > 1.3); i++) await drag('.ctl-aim', 0, -240);
  if (!(lastAim()?.angle > 1.3)) throw new Error(`aim never got steep: ${lastAim()?.angle}`);
  await pg.evaluate(() => {
    const track = document.querySelector('.ctl-power-track');
    const r = track.getBoundingClientRect();
    const at = { pointerId: 8, bubbles: true, clientX: r.x, clientY: r.y + r.height * 0.4 };
    const slider = document.querySelector('.ctl-power');
    slider.dispatchEvent(new PointerEvent('pointerdown', at));
    slider.dispatchEvent(new PointerEvent('pointerup', at));
  });
  step(`aim sent: ${JSON.stringify(lastAim())}`);
  await tapFire(pg);
  step('moved, aimed, fired');

  const sawEvent = (type) =>
    dFrames
      .slice(mark)
      .some((m) => m.type === 'eventBatch' && m.events.some((e) => e.type === type));
  await until('projectileFired in an eventBatch on display', () => sawEvent('projectileFired'));
  await until('explosion in an eventBatch on display', () => sawEvent('explosion'), 30000);
  step('projectileFired and explosion events reached the display');
  await until(
    'turn passes to other team',
    () => dFrames.slice(mark).some((m) => m.type === 'turnStart' && teamOf(m) !== startTeam),
    30000,
  );
  step('turn passed to the other team');
  // Polled like the demo: software GL can stall the page's repaint well past 10 s under load.
  await until(
    'other phone gets my-turn controls',
    () => idle.page.locator('.ctl.mine').count(),
    60000,
  );
  step('other phone now has controls');

  // A second display opened mid-match with no room code (as the printed TV link may be) joins the
  // running room. Opened after the crater exists, it must receive the terrain history and end up with
  // exactly the same terrain as the display that watched it happen.
  const probe = (pg) =>
    pg.evaluate(() => ({
      applied: window.__snailsTerrain?.applied() ?? 0,
      sum: window.__snailsTerrain?.checksum() ?? '',
    }));
  // The phones and the live display are done (the terrain no longer changes): record the live
  // terrain, then close them all so software GL has the CPU for the late display's scene build.
  if (shots) await display.screenshot({ path: join(shots, 'display-after-turn.png') });
  const live = await probe(display);
  if (live.sum === '') fail('live display exposes no terrain checksum');
  for (const p of phones) await p.page.close();
  await display.close();
  const late2 = await dctx.newPage();
  const l2Frames = watch(late2, 'late display 2', errors);
  await late2.goto(`${base}/display/`);
  await until(
    'late display welcomed into the running room',
    () => l2Frames.some((m) => m.type === 'welcome' && m.roomCode === code),
    60000,
  );
  await until(
    'late display 2 gets matchStarted, history and snapshot',
    () => ['matchStarted', 'terrainHistory', 'snapshot'].every((t) => has(l2Frames, t)),
    120000,
  );
  const history = l2Frames.find((m) => m.type === 'terrainHistory');
  if (!history.events.some((e) => e.type === 'terrainCarved')) fail('history has no carve');
  await until(
    'late display terrain equals the live display terrain',
    async () => {
      const b = await probe(late2);
      return live.sum === b.sum && b.applied >= 1;
    },
    120000,
  );
  step('late display reached the cratered terrain');
  await late2.close();

  if (errors.length) fail(`uncaught page errors:\n${errors.join('\n')}`);
  step('PASS');
} catch (e) {
  console.error(`[e2e] FAIL: ${e.message}`);
  process.exitCode = 1;
} finally {
  await browser?.close();
  server.kill();
}
