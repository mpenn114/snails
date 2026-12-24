// The only place that knows the UI: how a player turns, walks, aims and fires on the computer
// (solo) and on a phone. Replace the selectors here when the controls change.
import { between, profile } from './brain.mjs';

export const PHONE = {
  join: 'form.join button[type=submit]',
  ready: '.lobby button.ready',
  settings: '.lobby .settings summary',
  map: '.lobby .settings [data-key="mapStyle"]',
  start: '.lobby .start:not([disabled])',
  mine: '.ctl.mine',
  aiming: '.ctl.aiming',
  aimButton: '.ctl-aimbtn',
  stick: '.ctl-stick',
  slider: '.ctl-power-track',
  power: '.ctl-power-pct',
  next: '.ctl-next',
  fire: '.ctl-fire',
  jump: '.ctl-jump',
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const react = () => sleep(between(...profile.react));
/** Radians per pixel of the solo mouse aim (turn-controls). */
const MOUSE = 0.006;
const clamp = (v, max) => Math.max(-max, Math.min(max, v));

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
const count = (page, sel) => page.locator(sel).count();

/** Keyboard and mouse on the big screen. `yawOf` reads the active snail's facing. */
export function soloDriver(page, yawOf) {
  const hold = async (key, ms) => {
    await page.keyboard.down(key);
    await sleep(ms);
    await page.keyboard.up(key);
  };
  const power = () => number(page, '.lh-power span', /(\d+)%/);
  return {
    page,
    myTurn: async () => (await count(page, '.lh-row')) > 0,
    yaw: async () => yawOf(),
    angle: () => number(page, '.lh-angle span', /(-?\d+)/),
    power,
    walk: (ms) => hold('KeyW', ms),
    jump: () => page.keyboard.press('Space'),
    async takeAim() {
      if (!(await count(page, 'body.solo-aiming')))
        await page.mouse.click(320, 180, { button: 'right' });
    },
    /** Moving the mouse turns (dyaw) and raises (dpitch) the aim, in radians. */
    async aimBy(dyaw, dpitch) {
      // The aim follows relative movement: recentre with a button held, or it is undone.
      await page.mouse.down({ button: 'middle' });
      await page.mouse.move(320, 180);
      await page.mouse.up({ button: 'middle' });
      await page.mouse.move(320 - clamp(dyaw / MOUSE, 300), 180 - clamp(dpitch / MOUSE, 150), {
        steps: 3,
      });
    },
    async powerTo(target) {
      const notches = Math.round((target * 100 - (await power())) / 4) || 0;
      for (let i = 0; i < Math.abs(notches); i++)
        await page.mouse.wheel(0, notches > 0 ? -100 : 100);
    },
    fire: () => page.mouse.click(320, 180),
    nextTarget: async () => {},
  };
}

async function centre(page, sel) {
  const box = await page.locator(sel).last().boundingBox({ timeout: 30000 });
  return box ? { x: box.x + box.width / 2, y: box.y + box.height / 2, box } : null;
}

async function drag(page, from, dx, dy, holdMs = 0) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + dx, from.y + dy, {
    steps: Number(process.env.HUMAN_DRAG_STEPS ?? 6),
  });
  await sleep(holdMs);
  await page.mouse.up();
}

const tap = async (page, sel) => {
  const c = await centre(page, sel);
  if (!c) return;
  await page.mouse.move(c.x, c.y);
  await page.mouse.down();
  await sleep(90);
  await page.mouse.up();
};

/** What is under a thumb, to tell a broken bot from a broken game. */
export const under = (page, x, y) =>
  page.evaluate(([px, py]) => document.elementFromPoint(px, py)?.className?.toString(), [x, y]);

/** What a person does on a phone besides walking and shooting. */
function phoneExtras(page, stopAiming) {
  return {
    blocked: async () => (await count(page, '.ctl.blocked')) > 0,
    /** Opens the arsenal and takes another weapon that does damage, when there is one. */
    async pickWeapon() {
      await stopAiming();
      await tap(page, '.ctl-wbtn');
      const tiles = page.locator('.ctl-sheet.open .ctl-tile:not([disabled])', {
        hasText: 'Damage',
      });
      const found = await tiles.count();
      let name = null;
      if (found > 0) {
        const tile = tiles.nth(Math.floor(Math.random() * found));
        name = await tile.locator('.ctl-name').textContent();
        await tile.click({ timeout: 30000 }).catch(() => (name = null));
      }
      if ((await count(page, '.ctl-sheet.open')) > 0) await tap(page, '.ctl-sheet.open .ctl-close');
      return name;
    },
    /** Takes the first suggested research if the card is up. */
    async research() {
      const pick = page.locator('.rs-nudge button[data-tech]').first();
      if (!(await pick.isVisible().catch(() => false))) return false;
      return pick.click({ timeout: 5000 }).then(
        () => true,
        () => false,
      );
    },
  };
}

/** Thumbs on a phone. `sent` is that phone's outgoing messages (its own aim read-out). */
export function phoneDriver(page, sent) {
  const lastAim = () => [...sent].reverse().find((m) => m.type === 'aim');
  const deg = (r) => Math.round((r * 180) / Math.PI);
  const size = page.viewportSize();
  // A patch of bare screen: clear of the stick, the buttons and the top bar.
  const pad = { x: size.width * 0.42, y: size.height * 0.5 };
  const setAimMode = async (on) => {
    if ((await count(page, PHONE.aiming)) > 0 === on) return;
    await tap(page, PHONE.aimButton);
    // Like a player, wait to see the controls change before touching them.
    const state = on ? 'attached' : 'detached';
    await page.waitForSelector(PHONE.aiming, { state, timeout: 6000 }).catch(() => {});
  };
  // The stick is screen-relative: forward is wherever the snail faces in the picture. Like a
  // player, try a direction and switch to the next one when the snail does not set off.
  const pushes = [
    [0, -45],
    [45, 0],
    [-45, 0],
    [0, 45],
  ];
  let push = 0;
  return {
    page,
    otherWay: () => (push = (push + 1) % pushes.length),
    pad,
    myTurn: async () => (await count(page, PHONE.mine)) > 0,
    yaw: async () => lastAim()?.facing,
    angle: async () => deg(lastAim()?.angle ?? Math.PI / 4),
    power: () => number(page, PHONE.power, /(\d+)%/),
    async walk(ms) {
      await setAimMode(false);
      const stick = await centre(page, PHONE.stick);
      if (stick) await drag(page, stick, ...pushes[push], ms);
    },
    async jump() {
      await setAimMode(false);
      await tap(page, PHONE.jump);
    },
    takeAim: () => setAimMode(true),
    /** A finger drag: the gain depends on its speed, so callers look and correct. */
    aimBy: (dyaw, dpitch) => drag(page, pad, -clamp(dyaw * 120, 180), -clamp(dpitch * 120, 140)),
    async powerTo(target) {
      const track = await centre(page, PHONE.slider);
      if (!track) return;
      await drag(page, { x: track.x, y: track.box.y + track.box.height * (1 - target) }, 0, 0);
    },
    fire: () => tap(page, PHONE.fire),
    nextTarget: () => tap(page, PHONE.next),
    ...phoneExtras(page, () => setAimMode(false)),
  };
}
