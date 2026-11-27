import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const playwrightCli = path.join(root, 'node_modules', '@playwright', 'test', 'cli.js');
const randomSecret = () => randomBytes(18).toString('base64url');

const child = spawn(process.execPath, [playwrightCli, 'test', ...process.argv.slice(2)], {
  cwd: root,
  stdio: 'inherit',
  env: {
    ...process.env,
    E2E_ADMIN_PASSWORD: randomSecret(),
    E2E_MASTER_KEY: randomSecret(),
  },
});

child.on('exit', (code) => {
  process.exit(code ?? 1);
});
