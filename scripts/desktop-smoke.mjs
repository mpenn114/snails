#!/usr/bin/env node
// Launches the packaged desktop app, waits for the in-process server and checks it serves content.
// Linux: run under `xvfb-run -a` (CI does). Usage: node scripts/desktop-smoke.mjs
// Windows: runs the real installer first, launches the installed copy, then uninstalls it.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';
import process from 'node:process';

const release = path.resolve('apps/desktop/release');
const TIMEOUT_MS = 60_000;
const INSTALL_DIR = path.join(tmpdir(), 'snails-install-test');
const INSTALL_TIMEOUT_MS = 180_000;

/** Runs the installer silently, as a player's double-click would but without its window. */
function install() {
  const f = readdirSync(release).find((n) => /^Snails-.*\.exe$/.test(n));
  if (!f) throw new Error('installer not found');
  console.log(`installing ${f}`);
  // NSIS wants /D last and unquoted.
  const r = spawnSync(path.join(release, f), ['/S', `/D=${INSTALL_DIR}`], {
    timeout: INSTALL_TIMEOUT_MS,
    windowsVerbatimArguments: true,
  });
  if (r.error || r.status !== 0) throw new Error(`installer failed (${r.error ?? r.status})`);
  if (!existsSync(path.join(INSTALL_DIR, 'Snails.exe'))) throw new Error('nothing was installed');
  const link = path.join(homedir(), 'Desktop', 'Snails.lnk');
  console.log(`installed; desktop shortcut: ${existsSync(link) ? 'yes' : 'no'}`);
}

/** Uninstalls silently and waits for the program to be gone (the uninstaller runs detached). */
async function uninstall() {
  const f = readdirSync(INSTALL_DIR).find((n) => /^Uninstall.*\.exe$/.test(n));
  if (!f) throw new Error('uninstaller not found');
  spawnSync(path.join(INSTALL_DIR, f), ['/S'], { timeout: INSTALL_TIMEOUT_MS });
  for (let i = 0; i < 120 && existsSync(path.join(INSTALL_DIR, 'Snails.exe')); i++)
    await sleep(500);
  if (existsSync(path.join(INSTALL_DIR, 'Snails.exe'))) throw new Error('uninstall left the app');
  console.log('uninstalled');
}

/** Finds the packaged executable and launch args for this platform. */
function locate() {
  if (process.platform === 'linux') {
    const f = readdirSync(release).find((n) => n.endsWith('.AppImage'));
    return {
      cmd: path.join(release, f ?? 'missing.AppImage'),
      args: ['--appimage-extract-and-run', '--no-sandbox'],
    };
  }
  if (process.platform === 'win32') return { cmd: path.join(INSTALL_DIR, 'Snails.exe'), args: [] };
  const dir = readdirSync(release).find((n) => n.startsWith('mac'));
  return { cmd: path.join(release, dir ?? 'mac', 'Snails.app/Contents/MacOS/Snails'), args: [] };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  if (process.platform === 'win32') install();
  const { cmd, args } = locate();
  if (!existsSync(cmd)) throw new Error(`packaged app not found: ${cmd}`);
  console.log(`launching ${cmd}`);
  const child = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  let joinUrl = null;
  const onData = (b) => {
    out += b.toString();
    const m = /Snails join URL: (\S+)/.exec(out);
    if (m) joinUrl = m[1];
  };
  child.stdout.on('data', onData);
  child.stderr.on('data', onData);
  let exited = null;
  child.on('exit', (code) => (exited = code ?? -1));
  try {
    const deadline = Date.now() + TIMEOUT_MS;
    while (!joinUrl) {
      if (exited !== null) throw new Error(`app exited early (${exited})\n${out}`);
      if (Date.now() > deadline) throw new Error(`no join URL within timeout\n${out}`);
      await sleep(250);
    }
    const base = new URL(joinUrl);
    console.log(`join URL: ${joinUrl}`);
    let ok = false;
    while (!ok && Date.now() < deadline) {
      try {
        ok = (await fetch(new URL('/api/info', base))).status === 200;
      } catch {
        /* not up yet */
      }
      if (!ok) await sleep(500);
    }
    if (!ok) throw new Error('/api/info did not return 200 in time');
    console.log('/api/info 200');
    for (const p of ['/display/', '/']) {
      const res = await fetch(new URL(p, base));
      const body = await res.text();
      if (res.status !== 200 || !/<html/i.test(body)) {
        throw new Error(`${p} did not return HTML (${res.status})`);
      }
      console.log(`${p} returns HTML`);
    }
  } finally {
    if (exited === null) child.kill('SIGKILL');
    if (process.platform === 'win32')
      spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F']);
  }
  if (process.platform === 'win32') await uninstall();
}

main().then(
  () => {
    console.log('desktop smoke OK');
    process.exit(0);
  },
  (e) => {
    console.error(`desktop smoke FAILED: ${e.message}`);
    process.exit(1);
  },
);
