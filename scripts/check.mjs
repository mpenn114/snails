// Local gate: the same checks as `pnpm run ci`, with the independent ones running side by side.
// `pnpm check` builds the packages once, then runs lint, limits, typecheck, tests and app builds.
import { spawn } from 'node:child_process';

/** Runs a shell command, capturing output; resolves with its result. */
function run(name, cmd) {
  const started = Date.now();
  return new Promise((done) => {
    const child = spawn(cmd, { shell: true });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    child.on('close', (code) => {
      const secs = ((Date.now() - started) / 1000).toFixed(0);
      console.log(`${code === 0 ? 'ok  ' : 'FAIL'} ${name} (${secs}s)`);
      if (code !== 0) console.log(out.slice(-6000));
      done(code ?? 1);
    });
  });
}

const first = await run('build packages', 'pnpm build:packages');
if (first !== 0) process.exit(1);
const codes = await Promise.all([
  run('lint', 'pnpm lint'),
  run('limits', 'pnpm check-limits'),
  run('typecheck', 'pnpm -r --workspace-concurrency=1 typecheck'),
  run('tests', 'pnpm test'),
  run(
    'build apps',
    'pnpm -r --workspace-concurrency=1 --filter "./apps/*" --filter "!@snails/server" build',
  ),
]);
process.exit(codes.every((c) => c === 0) ? 0 : 1);
