// Time-sequence captures of explosions: `pnpm build && NODE_PATH=$(npm root -g) node e2e/vfx-sheet.mjs`.
// Writes one PNG per case (frames side by side, 60 fps frame numbers) into VFX_DIR.
// VFX_CASES=medium,salt limits the run; VFX_QUALITY picks the tier.
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium, startServer, step, watch } from './lib.mjs';

const out = resolve(process.env.VFX_DIR ?? join(process.cwd(), 'shots-out', 'vfx'));
mkdirSync(out, { recursive: true });
const FRAMES = (process.env.VFX_FRAMES ?? '1,3,6,12,20,35,60,100').split(',').map(Number);
const GL_ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const [width, height] = (process.env.VFX_SIZE ?? '640x400').split('x').map(Number);
const SIZE = { width, height };

/** name: [radius, weapon, camera distance] */
const CASES = {
  pebble: [3.5, 'base:pebble-toss', 9],
  blast: [6, 'base:mg09', 12],
  small: [1, 'base:mg09', 7],
  medium: [2.6, 'base:mg09', 11],
  huge: [6, 'base:radula-missile', 22],
  salt: [2.2, 'base:salt-shaker', 11],
  slime: [2.6, 'base:slime-grenade', 13],
  water: [2.6, 'base:dew-bomb', 13],
  spore: [2.6, 'base:spore-cloud', 13],
  leaf: [2, 'base:lettuce-wall', 11],
  nut: [2.4, 'base:conker-splitter', 12],
  egg: [3, 'base:egg-timer', 14],
  pepper: [2.6, 'base:pepper-sneeze', 13],
  magic: [2.2, 'base:swap-slug', 11],
  frost: [2.4, 'base:frost-lettuce', 12],
  lamp: [2.4, 'base:salt-lamp', 12],
  acid: [2, 'base:acid-rain', 11],
  beetle: [2.4, 'base:beetle-barrage', 12],
  drill: [2.2, 'base:shell-drill', 11],
  paper: [2.4, 'base:snail-mail', 12],
  splash: [1, 'water-entry', 9],
};

const only = process.env.VFX_CASES?.split(',');
const server = await startServer();
const browser = await chromium.launch({ args: GL_ARGS });
const errors = [];
const ctx = await browser.newContext({ viewport: SIZE, reducedMotion: 'reduce' });
const page = await ctx.newPage();
watch(page, 'vfx', errors);
const quality = process.env.VFX_QUALITY ?? 'high';
await page.goto(`${server.base}/display/harness.html?shot=1&cam=wide&seed=7&quality=${quality}`);
await page.waitForFunction(() => window.__shotReady === true, null, { timeout: 900000 });
const sheet = await ctx.newPage();

let index = 0;
for (const [name, [radius, weapon, distance]] of Object.entries(CASES)) {
  index += 1;
  if (only && !only.includes(name)) continue;
  const spot = [((index % 4) - 1.5) * 5, ((index % 3) - 1) * 5];
  const at = await page.evaluate(
    async ([r, w, x, z, d]) => {
      await window.__advance(240, 6);
      const p = await window.__boom(0.01, 'none', x, z);
      window.__look(p, d);
      await window.__advance(120, 6);
      if (w !== 'water-entry') return window.__boom(r, w, x, z);
      const s = window.__splash(r);
      window.__look({ x: s.x, y: p.y * 0.5, z: s.z }, d);
      window.__splash(r);
      return s;
    },
    [radius, weapon, spot[0], spot[1], distance],
  );
  const cells = [];
  let done = 0;
  for (const f of FRAMES) {
    await page.evaluate((n) => window.__advance(n, 3), f - done);
    done = f;
    const png = await page.screenshot({ timeout: 180000 });
    cells.push({ f, src: `data:image/png;base64,${png.toString('base64')}` });
  }
  await sheet.setViewportSize({ width: SIZE.width * 4, height: SIZE.height * 2 });
  await sheet.setContent(
    `<style>body{margin:0;display:grid;grid-template-columns:repeat(4,${SIZE.width}px);font:bold 28px sans-serif;color:#fff}
     div{position:relative;height:${SIZE.height}px}span{position:absolute;left:8px;top:4px;text-shadow:0 0 4px #000}img{display:block}</style>
     ${cells.map((c) => `<div><img src="${c.src}"><span>${name} f${c.f}</span></div>`).join('')}`,
  );
  await sheet.screenshot({ path: join(out, `${name}.png`), timeout: 180000 });
  step(`saved ${name}.png (blast at ${JSON.stringify(at)})`);
}
await browser.close();
server.server.kill();
if (errors.length) console.error(errors.slice(0, 10).join('\n'));
process.exit(errors.length ? 1 : 0);
