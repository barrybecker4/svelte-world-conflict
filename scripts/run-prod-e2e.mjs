#!/usr/bin/env node
/**
 * Run production smoke e2e against catalog games listed in scripts/prod-e2e-games.json.
 *
 * Usage:
 *   npm run test:e2e:prod:smoke
 *   npm run test:e2e:prod:smoke:one -- fermi-showdown
 *   PRODE2E_CONCURRENCY=2 npm run test:e2e:prod:smoke
 *
 * Requires E2E_CLEANUP_SECRET (same value as each Pages project's secret) for cleanup.
 */
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const manifestPath = path.join(rootDir, 'scripts/prod-e2e-games.json');

const args = process.argv.slice(2);
const oneIdx = args.indexOf('--one');
const onePackage = oneIdx >= 0 ? args[oneIdx + 1] : args[0]?.startsWith('-') ? undefined : args[0];

const concurrency = Math.max(1, Number.parseInt(process.env.PRODE2E_CONCURRENCY || '1', 10) || 1);

/** @type {{ games: Array<{ package: string; baseURL: string }> }} */
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
let games = manifest.games;
if (onePackage) {
    games = games.filter(g => g.package === onePackage);
    if (games.length === 0) {
        console.error(`Unknown package "${onePackage}". Known: ${manifest.games.map(g => g.package).join(', ')}`);
        process.exit(1);
    }
}

const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const reportRoot = path.join(rootDir, 'reports/prod-e2e', stamp);
mkdirSync(reportRoot, { recursive: true });

console.log(`Production smoke report dir: ${reportRoot}`);
console.log(`Games: ${games.map(g => g.package).join(', ')}`);
console.log(`Concurrency: ${concurrency}`);
if (!process.env.E2E_CLEANUP_SECRET) {
    console.warn('Warning: E2E_CLEANUP_SECRET unset — created games will not be deleted from production storage.');
}

/**
 * @param {{ package: string; baseURL: string }} game
 * @returns {Promise<{ package: string; baseURL: string; ok: boolean; durationMs: number; exitCode: number | null }>}
 */
function runGame(game) {
    const started = Date.now();
    const reportDir = path.join(reportRoot, game.package);
    mkdirSync(reportDir, { recursive: true });

    return new Promise(resolve => {
        const child = spawn('npm', ['run', 'test:e2e:prod:smoke', '-w', game.package], {
            cwd: rootDir,
            env: {
                ...process.env,
                PROD_E2E: '1',
                PROD_E2E_REPORT_DIR: reportDir,
                BASE_URL: process.env.BASE_URL || game.baseURL
            },
            stdio: 'inherit'
        });

        child.on('close', code => {
            resolve({
                package: game.package,
                baseURL: game.baseURL,
                ok: code === 0,
                durationMs: Date.now() - started,
                exitCode: code
            });
        });
    });
}

/** @type {Array<{ package: string; baseURL: string; ok: boolean; durationMs: number; exitCode: number | null }>} */
const results = [];

async function runPool() {
    let index = 0;
    const workers = Array.from({ length: Math.min(concurrency, games.length) }, async () => {
        while (index < games.length) {
            const current = games[index++];
            console.log(`\n=== ${current.package} (${current.baseURL}) ===\n`);
            results.push(await runGame(current));
        }
    });
    await Promise.all(workers);
}

await runPool();

results.sort((a, b) => a.package.localeCompare(b.package));

const passed = results.filter(r => r.ok);
const failed = results.filter(r => !r.ok);
const summaryLines = [
    `# Production smoke E2E — ${stamp}`,
    '',
    `- Total: ${results.length}`,
    `- Passed: ${passed.length}`,
    `- Failed: ${failed.length}`,
    `- Concurrency: ${concurrency}`,
    `- Cleanup secret set: ${process.env.E2E_CLEANUP_SECRET ? 'yes' : 'no'}`,
    '',
    '| Package | Result | Duration | URL |',
    '| --- | --- | --- | --- |',
    ...results.map(r => {
        const secs = (r.durationMs / 1000).toFixed(1);
        return `| ${r.package} | ${r.ok ? 'PASS' : `FAIL (${r.exitCode})`} | ${secs}s | ${r.baseURL} |`;
    }),
    '',
    failed.length
        ? `## Failures\n\n${failed.map(f => `- **${f.package}** — see \`${path.relative(rootDir, path.join(reportRoot, f.package))}\``).join('\n')}`
        : '## All games passed',
    ''
];

const summaryPath = path.join(reportRoot, 'summary.md');
writeFileSync(summaryPath, summaryLines.join('\n'));
writeFileSync(path.join(reportRoot, 'summary.json'), JSON.stringify({ stamp, concurrency, results }, null, 2));

console.log(`\n=== Summary ===`);
console.log(`Passed: ${passed.length}/${results.length}`);
console.log(`Report: ${summaryPath}`);
if (failed.length) {
    console.log(`Failed: ${failed.map(f => f.package).join(', ')}`);
    process.exit(1);
}
