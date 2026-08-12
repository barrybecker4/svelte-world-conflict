/**
 * Keep the Warfront room worker alive across wrangler crashes/reloads.
 * Frontend Vite HMR/full-reloads must not leave the match DO dead.
 */
import { spawn } from 'node:child_process';

const RESTART_MS = 1000;
const args = [
    'wrangler',
    'dev',
    '-c',
    'worker/wrangler.toml',
    '--port',
    '8793',
    '--inspector-port',
    '0',
    '--persist-to',
    'worker/.wrangler/state'
];

let child = null;
let shuttingDown = false;

function shutdown(signal) {
    shuttingDown = true;
    if (child && !child.killed) {
        child.kill(signal);
    }
    process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

function start() {
    if (shuttingDown) return;
    child = spawn('npx', args, {
        stdio: 'inherit',
        cwd: process.cwd(),
        env: process.env,
        shell: process.platform === 'win32'
    });
    child.on('exit', (code, signal) => {
        child = null;
        if (shuttingDown) return;
        console.error(
            `[ROOM] wrangler exited (code=${code ?? 'null'} signal=${signal ?? 'null'}); restarting in ${RESTART_MS}ms…`
        );
        setTimeout(start, RESTART_MS);
    });
}

start();
