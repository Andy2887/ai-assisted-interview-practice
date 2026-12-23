// `npm run dev`: the Python API (reloads on change) plus the Vite dev server (hot module reload).
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const apiPort = process.env.IDE_PORT || '8790';
const webPort = process.env.IDE_WEB_PORT || '5173';

function setup(command, args) {
  const done = spawnSync(command, args, { cwd: root, stdio: 'inherit' });
  if (done.status !== 0) process.exit(done.status ?? 1);
}

if (!existsSync(`${root}/.venv/bin/python`)) setup('python3', ['-m', 'venv', '.venv']);
setup('.venv/bin/python', ['-m', 'pip', 'install', '-q', '--disable-pip-version-check', '-r', 'server/requirements.txt']);
if (!existsSync(`${root}/web/node_modules/vite`)) setup('npm', ['--prefix', 'web', 'ci']);

const env = { ...process.env, IDE_PORT: apiPort, IDE_WEB_PORT: webPort };
const run = (command, args) => spawn(command, args, { cwd: root, env, stdio: 'inherit' });

const children = [
  run('.venv/bin/python', ['-m', 'uvicorn', 'server.app:app', '--host', '127.0.0.1', '--port', apiPort,
    '--reload', '--reload-dir', 'server']),
  run('npm', ['--prefix', 'web', 'run', 'dev']),
];

// If either one stops (port taken, Ctrl-C), stop the other too.
let stopping = false;
function stop(code) {
  if (stopping) return;
  stopping = true;
  children.forEach((child) => child.kill('SIGTERM'));
  process.exitCode = code;
}
children.forEach((child) => child.on('exit', (code) => stop(code ?? 0)));
process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));
