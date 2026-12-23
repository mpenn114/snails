// The only place that knows the UI: how a player turns, walks, aims and fires on the computer
// (solo) and on a phone. Replace the selectors here when the controls change.
import { REACT, between, wrap } from './brain.mjs';

export const PHONE = {
  join: 'form.join button[type=submit]',
  ready: '.lobby button.ready',
  settings: '.lobby .settings summary',
  map: '.lobby .settings [data-key="mapStyle"]',
  start: '.lobby .start:not([disabled])',
  mine: '.ctl.mine',
  stick: '.ctl-stick',
  aimArea: '.ctl-aim',
  fire: '.ctl-fire',
  power: '.ctl-gauge-pct',
  jump: '.ctl-jump',
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const react = () => sleep(between(...REACT));

/** Performs an input and reports whether anything the player can see changed. */
export async function tried(metrics, kind, read, act, wait = 4000) {
  const before = await read();
  await react();
  await act();
  const end = Date.now() + wait;
  let seen = false;
  while (!seen && Date.now() < end) {
    await sleep(150);
    seen = (await read()) !== before;
  }
  metrics.input(kind, seen);
  return seen;
}

const text = (page, sel) =>
  page
    .locator(sel)
    .first()
    .textContent({ timeout: 2000 })
    .catch(() => '');
const number = async (page, sel, re) => Number((await text(page, sel))?.match(re)?.[1] ?? NaN);

/** Keyboard and mouse on the big screen. */
export function soloDriver(page) {
  const angle = () => number(page, '.lh-angle span', /(-?\d+)/);
  const power = () => number(page, '.lh-power span', /(\d+)%/);
  const hold = async (key, ms) => {
    await page.keyboard.down(key);
    await sleep(ms);
    await page.keyboard.up(key);
  };
  return {
    myTurn: async () => (await page.locator('.lh-row').count()) > 0,
    angle,
    power,
    turn: (dir, ms) => hold(dir > 0 ? 'KeyA' : 'KeyD', ms),
    walk: (ms) => hold('KeyW', ms),
    jump: () => page.keyboard.press('Space'),
    async aimBy(radians) {
      const px = Math.max(-150, Math.min(150, -radians / 0.006));
      await page.mouse.move(320, 180);
      await page.mouse.move(320, 180 + px, { steps: 3 });
    },
    async powerTo(target) {
      const now = await power();
      const notches = Math.round((target * 100 - now) / 4);
      for (let i = 0; i < Math.abs(notches); i++)
        await page.mouse.wheel(0, notches > 0 ? -100 : 100);
    },
    async fire() {
      await page.mouse.down();
      await page.mouse.up();
    },
  };
}

async function centre(page, sel) {
  const box = await page.locator(sel).last().boundingBox({ timeout: 3000 });
  return box ? { x: box.x + box.width / 2, y: box.y + box.height / 2, box } : null;
}

async function drag(page, sel, dx, dy, holdMs = 0) {
  const c = await centre(page, sel);
  if (!c) return;
  await page.mouse.move(c.x, c.y);
  await page.mouse.down();
  await page.mouse.move(c.x + dx, c.y + dy, { steps: 5 });
  await sleep(holdMs);
  await page.mouse.up();
}

/** Thumbs on a phone. `sent` is that phone's outgoing messages (its own aim read-out). */
export function phoneDriver(page, sent) {
  const lastAim = () => [...sent].reverse().find((m) => m.type === 'aim');
  return {
    myTurn: async () => (await page.locator(PHONE.mine).count()) > 0,
    angle: async () => Math.round(((lastAim()?.angle ?? Math.PI / 4) * 180) / Math.PI),
    power: () => number(page, PHONE.power, /(\d+)%/),
    turn: (dir, ms) => drag(page, PHONE.stick, dir > 0 ? -45 : 45, 0, ms),
    walk: (ms) => drag(page, PHONE.stick, 0, -45, ms),
    jump: () =>
      page
        .locator(PHONE.jump)
        .last()
        .click({ timeout: 3000 })
        .catch(() => {}),
    aimBy: (radians) =>
      drag(page, PHONE.aimArea, 0, Math.max(-150, Math.min(150, -radians / 0.006))),
    // Power is the length of the hold on Fire, so it is set and fired in one go.
    powerTo: async function (target) {
      this.holdMs = Math.max(200, target * 1800);
    },
    async fire() {
      const c = await centre(page, PHONE.fire);
      if (!c) return;
      await page.mouse.move(c.x, c.y);
      await page.mouse.down();
      await sleep(this.holdMs ?? 1000);
      await page.mouse.up();
    },
  };
}

/** Turns in short presses until the snail faces `want`, like someone watching the arrow. */
export async function faceTowards(driver, world, snailId, want, metrics) {
  let sign = 1;
  for (let i = 0; i < 7; i++) {
    const read = () => world.update().snail(snailId)?.facing ?? 0;
    const error = wrap(want - read());
    if (Math.abs(error) < 0.12 || !(await driver.myTurn())) return;
    const ms = Math.min(900, Math.max(120, (Math.abs(error) / 2.5) * 1000));
    await tried(metrics, 'turn', read, () => driver.turn(Math.sign(error) * sign, ms));
    // Turned the wrong way: this control's left is the other way round.
    if (Math.abs(wrap(want - read())) > Math.abs(error) + 0.15) sign = -sign;
  }
}
