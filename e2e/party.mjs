// A whole evening's match, played by the human-like bot through the real controls on the default
// settings: N phones join, play to the awards, return to the lobby and start again.
// Usage: pnpm build && node e2e/party.mjs [phones]. E2E_SHOTS names a folder for screenshots.
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, devices, startServer, until, watch } from './lib.mjs';
import { createRanging, createWorld } from './human/brain.mjs';
import { PHONE, phoneDriver } from './human/drivers.mjs';
import { createMetrics, summarise } from './human/metrics.mjs';
import { playTurn } from './human/turn.mjs';

const COUNT = Number(process.argv[2] ?? 3);
const NAMES = ['Ann', 'Bob', 'Cat', 'Dev', 'Eve', 'Fay'].slice(0, COUNT);
const shots = process.env.E2E_SHOTS;
const slow = { timeout: 120000, noWaitAfter: true };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const began = Date.now();
const log = (m) => console.log(`[party +${Math.round((Date.now() - began) / 1000)}s] ${m}`);
const errors = [];

async function shot(page, name) {
  if (!shots) return;
  const path = join(shots, `${name}.png`);
  await page
    .screenshot({ path, timeout: 120000 })
    .catch((e) => log(`SHOT FAILED ${name}: ${e.message.split('\n')[0]}`));
  // A blank screen compresses to almost nothing.
  if (statSync(path, { throwIfNoEntry: false })?.size < 6000) log(`BLANK SCREEN? ${name}`);
}

/** Reports rejected commands, server errors and new page errors. */
function createAudit(pages) {
  const read = pages.map(() => 0);
  let seenErrors = 0;
  return () => {
    pages.forEach(({ name, frames }, i) => {
      for (; read[i] < frames.length; read[i]++) {
        const m = frames[read[i]];
        if (m.type === 'error') log(`SERVER ERROR to ${name}: ${m.code} ${m.message}`);
        if (m.type !== 'eventBatch') continue;
        for (const e of m.events)
          if (e.type === 'commandRejected') log(`REJECTED ${name}: ${e.command} ${e.reason}`);
      }
    });
    for (; seenErrors < errors.length; seenErrors++) log(`PAGE ERROR ${errors[seenErrors]}`);
  };
}

async function join_(browser, base, code, name) {
  const ctx = await browser.newContext({
    ...devices['Pixel 7'],
    viewport: { width: 839, height: 390 },
    deviceScaleFactor: 1,
  });
  // The cheapest picture: software rendering of several phones otherwise stalls every input.
  await ctx.addInitScript(() => localStorage.setItem('snails.phone-quality', 'low'));
  const page = await ctx.newPage();
  const frames = watch(page, name, errors);
  await page.goto(`${base}/?room=${code}`);
  await page.fill('#name', name);
  await page.fill('#room', code);
  await page.click(PHONE.join, slow);
  await page.click(PHONE.ready, slow);
  log(`${name} joined`);
  return { name, page, frames, driver: phoneDriver(page, frames.sent) };
}

const count = (frames, type) => frames.filter((m) => m.type === type).length;

/** One TV and one phone picture per round, noting a TV that has stopped changing. */
async function roundPictures(tv, active, label, round, pictures) {
  await shot(tv, `${label}-r${round}-tv`);
  if (shots) {
    const hash = readFileSync(join(shots, `${label}-r${round}-tv.png`)).toString('base64');
    if (hash === pictures.last) log(`FROZEN TV? round ${round} looks exactly like the last`);
    pictures.last = hash;
  }
  await shot(active.page, `${label}-r${round}-phone`);
}

/** Says what the active phone did in a turn that fired nothing. */
async function reportNoShot(active, since, label, done) {
  log(`turn ${done}: no shot`);
  const state = await active.page.evaluate(() => document.querySelector('.ctl')?.className);
  const sent = active.frames.sent
    .filter((m) => m._at >= since)
    .map((m) => `${m.type}@${((m._at - since) / 1000).toFixed(1)}`);
  log(`turn ${done}: controls "${state}", sent ${sent.slice(0, 40).join(' ')}`);
  await shot(active.page, `${label}-noshot-${done}`);
}

/** The active player's turn, while the others take any research offered. */
async function botTurn({ phones, world, label, metrics, ranging }, active, done) {
  const before = metrics.shots.bot;
  if (Math.random() < 0.35) {
    const name = await active.driver.pickWeapon().catch(() => null);
    if (name) log(`turn ${done}: takes ${name}`);
  }
  metrics.botTurns++;
  const since = Date.now();
  await playTurn(active.driver, world, ranging, world.turn.snailId, metrics).catch((e) =>
    log(`turn ${done}: bot: ${e.message.split('\n').slice(0, 4).join(' | ')}`),
  );
  for (const p of phones) {
    if (p !== active && (await p.driver.research())) log(`${p.name} takes a suggested research`);
  }
  if (metrics.shots.bot === before) await reportNoShot(active, since, label, done);
}

/** Only the active phone may show the controls. */
async function checkOwner({ phones, world }, active, done) {
  for (const p of phones) {
    if (p !== active && world.update().turns === done && (await p.driver.myTurn()))
      log(`WRONG OWNER: ${p.name} has controls on ${active.name}'s turn ${done}`);
  }
}

async function playMatch(tv, phones, world, audit, label, metrics) {
  const game = { phones, world, label, metrics, ranging: createRanging() };
  const pictures = { last: '' };
  let done = 0;
  let round = 0;
  let last = Date.now();
  const deadline = Date.now() + 55 * 60000;
  while (!world.update().ended && Date.now() < deadline) {
    audit();
    if (!world.turn || !world.snap || world.turns === done) {
      if (Date.now() - last > 200000) {
        log(`STUCK: no new turn for 150 s after turn ${done}`);
        await shot(tv, `${label}-stuck-tv`);
        for (const p of phones) await shot(p.page, `${label}-stuck-${p.name}`);
        last = Date.now();
      }
      await sleep(250);
      continue;
    }
    done = world.turns;
    last = Date.now();
    const active = phones.find((p) =>
      p.frames.some((f) => f.type === 'welcome' && f.playerId === world.turn.activePlayerId),
    );
    if (!active) {
      log(`turn ${done}: nobody holds it (${world.turn.activePlayerId})`);
      continue;
    }
    const newRound = Math.ceil(done / phones.length);
    log(`turn ${done} (round ${newRound}): ${active.name}`);
    const ready = await until('controls', () => active.driver.myTurn(), 40000).catch(() => false);
    if (!ready) {
      if (world.update().turns === done && !world.ended) {
        log(`NO CONTROLS for ${active.name} on turn ${done}`);
        await shot(active.page, `${label}-nocontrols-${done}`);
      }
      continue;
    }
    await checkOwner(game, active, done);
    if (newRound !== round) {
      round = newRound;
      await roundPictures(tv, active, label, round, pictures);
    }
    await botTurn(game, active, done);
  }
  audit();
  log(
    `blocked at first aim ${metrics.blockedShots}, turn ended blocked ${metrics.blockedTurns ?? 0}, of ${metrics.botTurns}`,
  );
  if (!world.ended) log(`NOT FINISHED after ${done} turns`);
  return { ...summarise(label, metrics, world, 0), winner: world.ended?.winnerTeamId ?? null };
}

async function endScreens(tv, phones, label) {
  await tv
    .waitForSelector('.awards', { timeout: 120000 })
    .catch(() => log('NO AWARDS SCREEN on TV'));
  await tv.setViewportSize({ width: 1920, height: 1080 });
  await sleep(4000);
  await shot(tv, `${label}-end-tv`);
  await tv.setViewportSize({ width: 640, height: 360 });
  for (const p of phones) await shot(p.page, `${label}-end-${p.name}`);
}

/** Back in the lobby, Ready must be on top (not under the match controls) and work. */
async function readyAgain(p) {
  await p.page.waitForSelector(PHONE.ready, { timeout: 60000 }).catch(() => {});
  await sleep(1500);
  const top = await p.page.evaluate(() => {
    const ready = document.querySelector('.lobby button.ready');
    if (!ready) return 'no Ready button';
    ready.scrollIntoView({ block: 'nearest' });
    const r = ready.getBoundingClientRect();
    const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return ready.contains(hit) ? 'ok' : `covered by ${hit?.className}`;
  });
  if (top !== 'ok') {
    log(`READY NOT TAPPABLE on ${p.name}: ${top}`);
    await shot(p.page, `lobby-again-${p.name}`);
  }
  await p.page.click(PHONE.ready, slow).catch(() => log(`${p.name} could not press Ready`));
}

const { server, base } = await startServer();
const browser = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
try {
  const tv = await (await browser.newContext({ viewport: { width: 640, height: 360 } })).newPage();
  const tvFrames = watch(tv, 'display', errors);
  await tv.goto(`${base}/display/?tier=low`);
  await tv.waitForFunction(
    () => document.querySelector('.lobby .code')?.textContent?.trim(),
    null,
    {
      timeout: 120000,
    },
  );
  const code = (await tv.locator('.lobby .code').first().textContent()).trim();
  const phones = [];
  for (const name of NAMES) phones.push(await join_(browser, base, code, name));
  const audit = createAudit([{ name: 'TV', frames: tvFrames }, ...phones]);
  const host = phones[0];
  await shot(tv, 'lobby-tv');
  // PARTY_TURN lengthens turns (and only that) on machines too slow for the default.
  const { PARTY_MAP, PARTY_TURN, PARTY_SNAILS } = process.env;
  if (PARTY_MAP || PARTY_TURN || PARTY_SNAILS) await host.page.click(PHONE.settings, slow);
  if (PARTY_MAP) await host.page.selectOption(PHONE.map, PARTY_MAP, slow);
  if (PARTY_SNAILS) {
    await host.page.fill('.lobby .settings input.snails', PARTY_SNAILS, slow);
    await host.page.press('.lobby .settings input.snails', 'Tab');
  }
  if (PARTY_TURN) {
    await host.page.fill('.lobby .settings input.turn', process.env.PARTY_TURN);
    await host.page.press('.lobby .settings input.turn', 'Tab');
    log(`turn length set to ${process.env.PARTY_TURN} s`);
  }
  await host.page.click(PHONE.start, slow);
  await until('match', () => count(host.frames, 'matchStarted') === 1, 180000);
  let world = null;
  const metrics = createMetrics((team) => world.players.some((p) => p.teamIds?.includes(team)));
  world = createWorld(host.frames, metrics.event);
  const row = await playMatch(tv, phones, world, audit, 'm1', metrics);
  log(`RESULT ${JSON.stringify(row)}`);
  if (world.ended) {
    await endScreens(tv, phones, 'm1');
    // PARTY_AFTER=rematch takes the one-tap path; otherwise back through the lobby.
    const after = process.env.PARTY_AFTER === 'rematch' ? 'rematch' : 'lobby';
    log(`after the awards: ${after}`);
    await host.page
      .click(`.again [data-again="${after}"]`, slow)
      .catch((e) => log(`NO ${after} BUTTON: ${e.message.split('\n')[0]}`));
    if (after === 'lobby') {
      for (const p of phones) await readyAgain(p);
      await shot(tv, 'lobby-again-tv');
      await host.page.click(PHONE.start, slow);
    }
    await until('second match', () => count(host.frames, 'matchStarted') === 2, 180000);
    await until(
      'second match turn',
      () =>
        host.frames
          .slice(host.frames.findLastIndex((m) => m.type === 'matchStarted'))
          .some((m) => m.type === 'turnStart'),
      180000,
    );
    await sleep(8000);
    await shot(tv, 'm2-tv');
    for (const p of phones) await shot(p.page, `m2-${p.name}`);
    log('REMATCH STARTED');
  }
  audit();
  log(`DONE with ${errors.length} page errors`);
} catch (e) {
  log(`FAIL: ${e.stack.split('\n').slice(0, 4).join(' | ')}`);
  if (errors.length) log(errors.join('\n'));
  process.exitCode = 1;
} finally {
  await browser.close();
  server.kill();
}
