// Stills of the splash, projectile ribbon and aim arc: `NODE_PATH=$(npm root -g) node e2e/vfx-shots.mjs`
// after `pnpm build`. Writes into VFX_DIR.
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium, startServer, step, watch } from './lib.mjs';

const out = resolve(process.env.VFX_DIR ?? join(process.cwd(), 'shots-out', 'vfx'));
mkdirSync(out, { recursive: true });
const GL_ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const only = process.env.VFX_SHOTS?.split(',');

const server = await startServer();
const browser = await chromium.launch({ args: GL_ARGS });
const errors = [];
const ctx = await browser.newContext({
  viewport: { width: 960, height: 540 },
  reducedMotion: 'reduce',
});
const quality = process.env.VFX_QUALITY ?? 'high';
for (const cam of ['aim', 'flight', 'wide', 'close']) {
  if (only && !only.includes(cam)) continue;
  const page = await ctx.newPage();
  watch(page, cam, errors);
  await page.goto(
    `${server.base}/display/harness.html?shot=1&cam=${cam}&seed=7&quality=${quality}`,
  );
  await page.waitForFunction(() => window.__shotReady === true, null, { timeout: 900000 });
  await page.screenshot({ path: join(out, `${cam}.png`), timeout: 180000 });
  step(`saved ${cam}.png`);
  await page.close();
}
await browser.close();
server.server.kill();
if (errors.length) console.error(errors.slice(0, 10).join('\n'));
process.exit(errors.length ? 1 : 0);
