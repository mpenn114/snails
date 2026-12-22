// Renders every synthesised sound offline in headless Chromium, writes WAVs and spectrograms, and
// prints level statistics. Exits non-zero on clipping, DC offset or non-finite samples.
// Usage: pnpm build:packages && NODE_PATH=$(npm root -g) node scripts/audio-preview.mjs [outDir] [filter]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyse } from './audio-analyse.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'packages/render/dist');
const outDir = resolve(process.argv[2] ?? 'audio-preview');
const filter = process.argv[3] ?? '';
mkdirSync(outDir, { recursive: true });

const cue = (name, req, seconds = 3) => ({ name, seconds, cues: [req] });
const weapons = [
  'salt-shaker',
  'slime-grenade',
  'slime-rope',
  'dew-bomb',
  'spore-cloud',
  'beetle-barrage',
  'radula-missile',
  'shell-drill',
  'pebble-roller',
  'pebble-toss',
  'shell-bash',
  'snail-mail',
  'lettuce-wall',
  'dew-whirl',
  'pepper-sneeze',
  'seed-pod-mine',
  'conker-splitter',
  'acid-rain',
  'egg-timer',
  'frost-lettuce',
  'salt-lamp',
  'swap-slug',
];
const plain = [
  'splash',
  'hurt',
  'crack',
  'death',
  'shellTap',
  'crystalChime',
  'bonk',
  'goo',
  'sporePuff',
  'ropeTwang',
  'jump',
  'airJump',
  'land',
  'squelch',
  'crateSpawn',
  'crateLand',
  'crateBreak',
  'cratePickup',
  'heal',
  'incoming',
  'siren',
  'waterRise',
  'heartbeat',
  'timerWarning',
  'turnStart',
  'weaponSelect',
  'uiClick',
  'researchStart',
  'researchComplete',
  'hillScored',
  'victory',
  'defeat',
  'sneeze',
  'wallGrow',
  'whirl',
  'acidCloud',
  'saltGlow',
  'mineArm',
  'mineBeep',
  'barrelHiss',
  'barrelBurst',
  'boing',
  'swap',
  'eggStick',
  'backflip',
  'retreat',
  'hatch',
];
const jobs = [
  ...weapons.map((w) => cue(`fire-${w}`, { id: 'fire', weaponId: `base:${w}` }, 2)),
  ...[1.2, 3, 5].map((r) => cue(`explosion-r${r}`, { id: 'explosion', radius: r }, 4)),
  ...[
    'slime-grenade',
    'salt-shaker',
    'spore-cloud',
    'dew-bomb',
    'egg-timer',
    'frost-lettuce',
    'conker',
    'seed-pod-mine',
  ].map((w) => cue(`explosion-${w}`, { id: 'explosion', weaponId: `base:${w}`, radius: 2.5 })),
  ...plain.map((id) => cue(id, { id }, id === 'victory' || id === 'siren' ? 4 : 2.5)),
  ...['select', 'ouch', 'scared', 'cheer', 'taunt', 'die', 'effort'].map((mood) =>
    cue(`voice-${mood}`, { id: 'voice', mood, snailId: 'red-1' }, 2),
  ),
  ...['lobby', 'match', 'tense', 'sudden', 'victory'].map((mood) => ({
    name: `music-${mood}`,
    seconds: mood === 'match' ? 40 : 24,
    mood,
    cues: [],
  })),
  { name: 'ambience', seconds: 12, ambience: 0.5, cues: [] },
  {
    name: 'mix-battle',
    seconds: 16,
    mood: 'match',
    ambience: 0.4,
    cues: [
      { id: 'turnStart', delay: 0.5 },
      { id: 'voice', mood: 'select', snailId: 'red-1', delay: 1.3 },
      { id: 'fire', weaponId: 'base:dew-bomb', delay: 4 },
      { id: 'explosion', radius: 4, delay: 6 },
      { id: 'explosion', radius: 5, delay: 6.1 },
      { id: 'explosion', radius: 3, delay: 6.2 },
      { id: 'voice', mood: 'ouch', snailId: 'blue-2', delay: 6.5 },
      { id: 'voice', mood: 'die', snailId: 'blue-1', delay: 8 },
      { id: 'victory', delay: 11 },
    ],
  },
].filter((j) => j.name.includes(filter));

/** Runs in the page: renders one job and returns mono-mixable channel data. */
async function renderJob(job) {
  const at = (p) => import(`http://audio.test/audio/${p}`);
  const [{ createMixer }, { renderCue }, { createConductor }, { createAmbience }] =
    await Promise.all([at('mixer.js'), at('player.js'), at('conductor.js'), at('ambience.js')]);
  const rate = 44100;
  const ac = new OfflineAudioContext(2, Math.ceil(job.seconds * rate), rate);
  const mixer = createMixer(ac);
  mixer.setMaster(0.8);
  if (job.mood) {
    const c = createConductor(ac, mixer);
    c.setMood(job.mood);
    c.setIntensity(job.mood === 'match' ? 3 : 2);
    c.tick(job.seconds);
  }
  if (job.ambience !== undefined) {
    const a = createAmbience(ac, mixer);
    a.setWind(job.ambience);
    a.tick(job.seconds);
  }
  for (const c of job.cues) renderCue(ac, mixer, c, 0.02);
  const buf = await ac.startRendering();
  const pack = (d) => {
    const bytes = new Uint8Array(d.buffer);
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000)
      s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(s);
  };
  return { rate, channels: [pack(buf.getChannelData(0)), pack(buf.getChannelData(1))] };
}

const browser = await chromium.launch();
const page = await browser.newPage();
await page.route('http://audio.test/**', (route) => {
  const path = new URL(route.request().url()).pathname;
  if (path === '/') return route.fulfill({ contentType: 'text/html', body: '<html></html>' });
  return route.fulfill({ contentType: 'text/javascript', body: readFileSync(join(dist, path)) });
});
page.on('pageerror', (e) => console.error(e.message));
await page.goto('http://audio.test/');

const failures = [];
const rows = [];
for (const job of jobs) {
  const { rate, channels } = await page.evaluate(renderJob, job);
  const data = channels.map((c) => {
    const b = Buffer.from(c, 'base64');
    return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  });
  const { stats, wav, png } = analyse(data, rate);
  writeFileSync(join(outDir, `${job.name}.wav`), wav);
  writeFileSync(join(outDir, `${job.name}.png`), png);
  rows.push({ name: job.name, ...stats });
  if (stats.bad || stats.peak >= 0.999 || Math.abs(stats.dc) > 0.01 || stats.peak < 0.005) {
    failures.push(job.name);
  }
}
await browser.close();
console.table(rows);
writeFileSync(join(outDir, 'stats.json'), JSON.stringify(rows, null, 2));
if (failures.length) {
  console.error('FAILED:', failures.join(', '));
  process.exit(1);
}
