// Headless test runner: bundles each tests/*.test.ts with esbuild and runs it in Node.
// No browser needed — see tests/stub.ts for the canvas/DOM fakes.
import { build } from 'esbuild';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const out = mkdtempSync(join(tmpdir(), 'ember-tests-'));
const files = readdirSync(here).filter((f) => f.endsWith('.test.ts')).sort();
const only = process.argv.slice(2);
let bad = 0;

for (const f of files) {
  const name = f.replace('.test.ts', '');
  if (only.length && !only.includes(name)) continue;
  console.log(`\n── ${name} ${'─'.repeat(Math.max(0, 50 - name.length))}`);
  const bundle = join(out, name + '.mjs');
  try {
    await build({
      entryPoints: [join(here, f)],
      bundle: true,
      platform: 'node',
      format: 'esm',
      outfile: bundle,
      logLevel: 'warning',
    });
  } catch (e) {
    console.error('BUILD FAILED for', f);
    bad++;
    continue;
  }
  const r = spawnSync(process.execPath, [bundle], { stdio: 'inherit' });
  if (r.status !== 0) bad++;
}

rmSync(out, { recursive: true, force: true });
console.log(bad ? `\n${bad} test file(s) failed` : '\nAll test files passed');
process.exit(bad ? 1 : 0);
