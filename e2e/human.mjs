// A bot that plays like a person, through real UI input only, and reports how playable the game
// was. Usage: pnpm build && pnpm e2e:human [mode-style ...]
//   modes: solo (keyboard and mouse against a CPU), party (two phones and the TV)
//   styles: island, canyon, highlands. HUMAN_MINUTES caps each match (default 8).
// Each scenario runs in its own process. Software rendering is slow, so compare runs made on the
// same machine; a dead input is one with no visible change within 4 s.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { TERRAIN_STYLES } from '../packages/core/dist/index.js';
import { runScenario } from './human/scenario.mjs';

const minutes = Number(process.env.HUMAN_MINUTES ?? 8);
const styles = TERRAIN_STYLES.filter((s) => /^(island|canyon|highlands)$/.test(s));

function child(name) {
  return new Promise((done) => {
    const proc = spawn('node', [fileURLToPath(import.meta.url), '--one', name], {
      stdio: ['ignore', 'pipe', 'inherit'],
    });
    let row = null;
    let buffer = '';
    proc.stdout.on('data', (d) => {
      buffer += d;
      const lines = buffer.split('\n');
      buffer = lines.pop();
      for (const line of lines) {
        if (line.startsWith('RESULT ')) row = JSON.parse(line.slice(7));
        else if (line.startsWith('[human]')) console.log(`${name}: ${line.slice(8)}`);
      }
    });
    proc.on('close', (code) => done(row ?? { scenario: name, failed: `exit ${code}` }));
  });
}

const args = process.argv.slice(2);
if (args[0] === '--one') {
  const [mode, style] = args[1].split('-');
  await runScenario(mode, style, minutes);
} else {
  const names = args.length
    ? args
    : ['solo', 'party'].flatMap((m) => styles.map((s) => `${m}-${s}`));
  const rows = [];
  for (const name of names) {
    rows.push(await child(name));
    console.log(`RESULT ${JSON.stringify(rows.at(-1))}`);
  }
  console.table(rows.map((r) => ({ ...r, deadByKind: JSON.stringify(r.deadByKind) })));
}
