import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { gzipSync } from 'node:zlib';

const execFileAsync = promisify(execFile);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distDir = path.join(root, 'dist');
const MAX_FIRST_LOAD_JS_GZIP_BYTES = 200 * 1024;

let guardBlockedBuild = false;
try {
  await execFileAsync(
    process.execPath,
    [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'build'],
    {
      cwd: root,
      env: { ...process.env, VITE_DATA_MODE: 'local' },
    },
  );
} catch (error) {
  const stderr = typeof error?.stderr === 'string' ? error.stderr : '';
  const stdout = typeof error?.stdout === 'string' ? error.stdout : '';
  const output = `${stdout}\n${stderr}`;
  assert.match(output, /LOCAL DEV MODE/i, 'Build failure should cite LOCAL DEV MODE guard');
  guardBlockedBuild = true;
}

assert.ok(guardBlockedBuild, 'Production vite build MUST fail when VITE_DATA_MODE=local');

const indexHtml = await readFile(path.join(distDir, 'index.html'), 'utf8');
const initialJsPaths = new Set();

for (const match of indexHtml.matchAll(/<script[^>]+src="([^"]+)"/g)) {
  initialJsPaths.add(match[1]);
}
for (const match of indexHtml.matchAll(/<link[^>]+rel="modulepreload"[^>]+href="([^"]+)"/g)) {
  initialJsPaths.add(match[1]);
}

let firstLoadJsGzip = 0;
for (const rel of initialJsPaths) {
  const cleanRel = rel.replace(/^\//, '');
  const content = await readFile(path.join(distDir, cleanRel));
  firstLoadJsGzip += gzipSync(content).byteLength;
}

const assetsDir = path.join(distDir, 'assets');
const assetFiles = await readdir(assetsDir);
for (const fileName of assetFiles) {
  if (!fileName.endsWith('.js')) continue;
  const content = await readFile(path.join(assetsDir, fileName), 'utf8');
  assert.ok(
    !content.includes('LOCAL DEV MODE — NOT SECURE') && !content.includes('arata-panel-local'),
    `Local dev adapter leaked into production asset: ${fileName}`,
  );
}

console.log(
  `local-mode build guard passed (first-load JS gzip: ${(firstLoadJsGzip / 1024).toFixed(1)} KB / 200.0 KB budget)`,
);
assert.ok(
  firstLoadJsGzip <= MAX_FIRST_LOAD_JS_GZIP_BYTES,
  `First-load JS gzipped size (${firstLoadJsGzip}) exceeds 200 KB budget`,
);
