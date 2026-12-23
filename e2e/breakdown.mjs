// Where a frame's draw calls and triangles go, from the display harness with 3 teams of 3.
// Usage: pnpm build && NODE_PATH=$(npm root -g) node e2e/breakdown.mjs [tier] [map]
import { chromium, startServer } from './lib.mjs';

const [tier = 'medium', map = 'canyon'] = process.argv.slice(2);
const { server, base } = await startServer();
const browser = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
  await page.goto(
    `${base}/display/harness.html?tier=${tier}&seed=2&speed=1&teams=3&snails=3&style=${map}&profile=1`,
  );
  for (let i = 0, quiet = 0; i < 90 && quiet < 3; i++) {
    await page.waitForTimeout(1000);
    const s = await page.evaluate(() => window.__perf ?? null);
    quiet = s?.chunks?.backlog === 0 ? quiet + 1 : 0;
  }
  const rows = await page.evaluate(async () => {
    const gl = window.__gl;
    const draw = gl.renderBufferDirect;
    const seen = new Map();
    gl.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
      const names = [];
      for (let o = object; o && o.type !== 'Scene'; o = o.parent) names.unshift(o.name || o.type);
      const pass = scene === null ? 'shadow' : object.parent ? 'colour' : 'fullscreen';
      const count = geometry.index?.count ?? geometry.attributes.position.count;
      const n = Math.min(count, geometry.drawRange.count) / 3;
      const tris = pass === 'fullscreen' ? 0 : n * (object.isInstancedMesh ? object.count : 1);
      const key = `${pass}|${names.slice(0, 3).join('/')}|${material.type}`;
      const row = seen.get(key) ?? { calls: 0, tris: 0 };
      row.calls++;
      row.tris += tris;
      seen.set(key, row);
      return draw.call(this, camera, scene, geometry, material, object, group);
    };
    // Let the patched method see one whole frame.
    await new Promise((r) => requestAnimationFrame(r));
    seen.clear();
    for (let i = 0; i < 30; i++) await new Promise((r) => requestAnimationFrame(r));
    gl.renderBufferDirect = draw;
    return [...seen].map(([key, v]) => ({ key, calls: v.calls / 30, tris: v.tris / 30 }));
  });
  const total = (pass, f) =>
    rows.filter((r) => r.key.startsWith(pass)).reduce((n, r) => n + r[f], 0);
  console.log(`== ${tier} ${map} (average frame of 30)`);
  for (const pass of ['colour', 'shadow', 'fullscreen'])
    console.log(
      `${pass}: ${Math.round(total(pass, 'calls'))} draws, ${Math.round(total(pass, 'tris') / 1000)}k`,
    );
  for (const r of rows.sort((a, b) => b.calls - a.calls).slice(0, 28))
    console.log(
      `  ${r.calls.toFixed(1).padStart(5)} ${String(Math.round(r.tris / 1000)).padStart(5)}k ${r.key}`,
    );
  console.log('by triangles');
  for (const r of rows.sort((a, b) => b.tris - a.tris).slice(0, 14))
    console.log(
      `  ${r.calls.toFixed(1).padStart(5)} ${String(Math.round(r.tris / 1000)).padStart(5)}k ${r.key}`,
    );
} finally {
  await browser.close();
  server.kill();
}
