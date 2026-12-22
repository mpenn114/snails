// Visual reference screenshots: `pnpm build && NODE_PATH=$(npm root -g) pnpm shots`.
// Writes PNGs plus index.html (contact sheet) into SHOTS_DIR (default ./shots-out).
// Options: --compare <oldDir>  adds before/after columns from a previous run.
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { chromium, devices, fail, startServer, step, until, watch } from './lib.mjs';

/**
 * Screenshot timeout: one High-tier frame (post-processing, shadows) can take well over
 * Playwright's 30 s default on GPU-less CI runners with software GL.
 */
const SHOT_TIMEOUT = 180000;

/**
 * Display viewport. `SHOTS_SMALL=1` (set in CI) renders at 960x540: a 1080p High-tier frame takes
 * minutes on GPU-less runners, a quarter of the pixels keeps the job practical.
 */
const DISPLAY_VIEWPORT =
  process.env.SHOTS_SMALL === '1' ? { width: 960, height: 540 } : { width: 1920, height: 1080 };

const out = resolve(process.env.SHOTS_DIR ?? join(process.cwd(), 'shots-out'));
const cmpIdx = process.argv.indexOf('--compare');
const compareDir = cmpIdx > 0 ? resolve(process.argv[cmpIdx + 1] ?? '') : null;
mkdirSync(out, { recursive: true });

const PHONE_VIEWPORT = { width: 390, height: 844 };
const GL_ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const DISPLAY_SHOTS = [
  ['display-close', 'close', 'Display 1920x1080, High: close-up of one snail'],
  [
    'display-close-ground',
    'close',
    'Display, High: close-up from the landward side so the contact shadow and slope grounding read',
    '&az=2.4&dist=2.8',
  ],
  ...['turntable', 'expressions', 'actions', 'hats', 'hats2', 'hatsback'].map((sheet) => [
    `snail-${sheet}`,
    'close',
    `Snail studio: ${sheet} sheet`,
    `&studio=${sheet}`,
  ]),
  ['display-wide', 'wide', 'Display 1920x1080, High: wide overview of the island'],
  ['display-crater', 'crater', 'Display 1920x1080, High: fresh explosion crater'],
  [
    'display-crater-flash',
    'crater',
    'Display 1920x1080, High: explosion flash moment (about 0.05 s after the blast)',
    '&fx=3',
  ],
  [
    'display-crater-smoke',
    'crater',
    'Display 1920x1080, High: explosion smoke and embers (about 0.5 s after the blast)',
    '&fx=30',
  ],
  [
    'display-flight',
    'flight',
    'Display 1920x1080, High: projectile mid-flight with its puff trail',
  ],
  ['display-aim', 'aim', 'Display 1920x1080, High: dotted aim arc and landing ring'],
  [
    'display-research',
    'close',
    'Display 1920x1080, High: researched shell looks (iron spikes, shimmer)',
    '&research=shimmer',
  ],
  [
    'display-review-tiers',
    'wide',
    'Display, High: shell tiers in a row (plain, chalky, calcified, iron, crystal)',
    '&review=tiers',
  ],
  [
    'display-review-cracks',
    'wide',
    'Display, High: crack states at health 100/70/40/15%',
    '&review=cracks',
  ],
  [
    'display-review-tiers-phone',
    'wide',
    'Phone-size proxy 390x844 (display harness, no phone spectate path): shell tiers',
    '&review=tiers',
    PHONE_VIEWPORT,
  ],
  [
    'display-review-cracks-phone',
    'wide',
    'Phone-size proxy 390x844 (display harness): crack states',
    '&review=cracks',
    PHONE_VIEWPORT,
  ],
  ...['archipelago', 'highlands', 'caverns', 'canyon'].map((style) => [
    `display-style-${style}`,
    'wide',
    `Display 1920x1080, High: wide overview of the ${style} map style`,
    `&style=${style}`,
  ]),
];
// SHOTS_EXTRA='&seed=3' is appended to every display shot URL (e.g. to try another seed or style).
const shotsExtra = process.env.SHOTS_EXTRA ?? '';
// SHOTS_ONLY=display-flight,display-aim limits the run (and the phone shot unless phone-my-turn is listed) while iterating.
const only = process.env.SHOTS_ONLY?.split(',');
const captions = [];

async function displayShots(browser, base, errors) {
  const ctx = await browser.newContext({
    viewport: DISPLAY_VIEWPORT,
    deviceScaleFactor: 1,
    reducedMotion: 'reduce',
  });
  for (const [name, cam, caption, extra = '', viewport = DISPLAY_VIEWPORT] of DISPLAY_SHOTS) {
    if (only && !only.includes(name)) continue;
    const page = await ctx.newPage();
    watch(page, name, errors);
    await page.setViewportSize(viewport);
    // Later params win (SHOTS_EXTRA='&seed=3' overrides the default seed).
    const query = new URLSearchParams(`shot=1&cam=${cam}&seed=7&quality=high${extra}`);
    for (const [k, v] of new URLSearchParams(shotsExtra)) query.set(k, v);
    await page.goto(`${base}/display/harness.html?${query}`);
    await page.waitForFunction(() => window.__shotReady === true, null, { timeout: 900000 });
    await page.screenshot({ path: join(out, `${name}.png`), timeout: SHOT_TIMEOUT });
    captions.push({ file: `${name}.png`, caption });
    step(`saved ${name}.png`);
    await page.close();
  }
  await ctx.close();
}

/**
 * Waits until two screenshots 500 ms apart are identical, or 30 s pass. A live match keeps
 * animating (timer, water), so on slow software GL the time budget is what usually ends it.
 */
async function settled(page) {
  let prev = null;
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    const buf = await page.screenshot({ timeout: SHOT_TIMEOUT });
    if (prev && Buffer.compare(prev, buf) === 0) return;
    prev = buf;
    await page.waitForTimeout(500);
  }
}

/** Broadcast HUD states scripted by the display's `?demo=` harness (see harness/hud-demo.ts). */
const HUD_SHOTS = [
  ['hud-play', 'play', 'TV HUD: scoreboard, round, timer dial and wind'],
  ['hud-turn', 'turn', 'TV HUD: turn intro banner'],
  ['hud-urgent', 'urgent', 'TV HUD: last five seconds of the turn'],
  ['hud-combat', 'combat', 'TV HUD: weapon callout, damage numbers, kill feed, announcer'],
  ['hud-sudden', 'sudden', 'TV HUD: sudden death'],
  ['hud-victory', 'victory', 'TV HUD: victory title card'],
  ['hud-awards', 'awards', 'TV HUD: awards screen'],
  ['hud-pause', 'pause', 'TV HUD: host menu'],
];

async function hudShots(browser, base, errors) {
  const ctx = await browser.newContext({ viewport: DISPLAY_VIEWPORT, deviceScaleFactor: 1 });
  for (const [name, state, caption] of HUD_SHOTS) {
    if (only && !only.includes(name)) continue;
    const page = await ctx.newPage();
    watch(page, name, errors);
    await page.goto(`${base}/display/?demo=${state}&tier=medium&mute=1`);
    await page.waitForFunction(() => window.__hudReady === true, null, { timeout: 900000 });
    await page.waitForTimeout(Number(process.env.SHOTS_HUD_WAIT ?? 1600));
    await page.screenshot({ path: join(out, `${name}.png`), timeout: SHOT_TIMEOUT });
    captions.push({ file: `${name}.png`, caption });
    step(`saved ${name}.png`);
    await page.close();
  }
  await ctx.close();
}

/** Opens the research screen on the phone and saves its screenshot. */
async function researchShot(active) {
  await active.locator('button.shell-btn', { hasText: 'Research' }).click();
  await active.waitForSelector('.rs.open .rs-card', { timeout: 30000 });
  await active.screenshot({ path: join(out, 'phone-research.png'), timeout: SHOT_TIMEOUT });
  captions.push({
    file: 'phone-research.png',
    caption: 'Phone 390x844: research screen (Calcium, queue, four-branch tech tree)',
  });
  step('saved phone-research.png');
}

/** Waits for the lobby's slot chip to show the auto-assigned team. */
const untilTeam = (page, name, team) =>
  until(`${name} gets team ${team}`, async () =>
    (await page
      .locator('.lobby .slot')
      .textContent({ timeout: 500 })
      .catch(() => '')) === team
      ? true
      : null,
  );

async function phoneShot(browser, base, errors) {
  const mk = () =>
    browser.newContext({
      ...devices['Pixel 7'],
      viewport: { width: 390, height: 844 },
      screenSize: { width: 390, height: 844 },
      deviceScaleFactor: 1,
      reducedMotion: 'reduce',
    });
  // The TV here only hosts the match; keep it small so it costs little GPU time on CI.
  const dctx = await browser.newContext({ viewport: { width: 640, height: 360 } });
  const display = await dctx.newPage();
  watch(display, 'display', errors);
  await display.goto(`${base}/display/`);
  const code = (
    await until('room code', () =>
      display
        .locator('.lobby .code')
        .first()
        .textContent({ timeout: 500 })
        .catch(() => ''),
    )
  ).trim();
  const phones = [];
  for (const [i, team, name] of [
    [0, 'A', 'Ann'],
    [1, 'B', 'Bob'],
  ]) {
    const page = await (await mk()).newPage();
    watch(page, name, errors);
    await page.goto(`${base}/?room=${code}`);
    await page.fill('#name', name);
    await page.fill('#room', code);
    await page.click('form.join button[type=submit]');
    // Teams are auto-assigned on join (the `.teams` row is only for hot-seat), so just check the slot.
    await untilTeam(page, name, team);
    await page.click(`.lobby .colours button.pick:not([disabled]) >> nth=${i}`);
    await page.click('.lobby button.ready');
    phones.push(page);
  }
  await until('start enabled', () => phones[0].locator('.lobby .start:not([disabled])').count());
  await phones[0].click('.lobby .start');
  const active = await until(
    'phone with own turn',
    async () => {
      for (const p of phones) if (await p.locator('.ctl.mine').count()) return p;
      return null;
    },
    60000,
  );
  await settled(active);
  await active.screenshot({ path: join(out, 'phone-my-turn.png'), timeout: SHOT_TIMEOUT });
  captions.push({
    file: 'phone-my-turn.png',
    caption: 'Phone 390x844, Mobile tier: in-match view on own turn (live match, random seed)',
  });
  step('saved phone-my-turn.png');
  await researchShot(active);
  await dctx.close();
}

function sheet() {
  const cell = (c) => {
    const old =
      compareDir && existsSync(join(compareDir, c.file))
        ? `<figure><img src="${relative(out, join(compareDir, c.file))}" alt="before"><figcaption>before</figcaption></figure>`
        : '';
    return `<section><h2>${c.caption}</h2><div class="pair">${old}<figure><img src="${c.file}" alt="${c.file}"><figcaption>${compareDir ? 'after: ' : ''}${c.file}</figcaption></figure></div></section>`;
  };
  const body = captions.map((c) => cell(c)).join('\n');
  writeFileSync(
    join(out, 'index.html'),
    `<!doctype html><meta charset="utf-8"><title>Snails reference shots</title>
<style>body{font:14px system-ui;background:#222;color:#eee;margin:16px}img{max-width:100%;border:1px solid #555}
.pair{display:flex;gap:12px;flex-wrap:wrap}figure{margin:0;flex:1 1 300px}figcaption{opacity:.7;padding:4px 0}h2{font-size:16px}</style>
<h1>Snails reference shots</h1>${body}
`,
  );
}

const { server, base } = await startServer();
let browser;
const errors = [];
try {
  browser = await chromium.launch({ args: GL_ARGS });
  await displayShots(browser, base, errors);
  await hudShots(browser, base, errors);
  if (!only || only.includes('phone-my-turn')) await phoneShot(browser, base, errors);
  sheet();
  if (errors.length) fail(`uncaught page errors:\n${errors.join('\n')}`);
  step(`done: ${out} (${readdirSync(out).length} files)`);
} catch (e) {
  console.error(`[shots] FAIL: ${e.message}`);
  process.exitCode = 1;
} finally {
  await browser?.close();
  server.kill();
}
