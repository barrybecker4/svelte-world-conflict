#!/usr/bin/env node
/**
 * Run production e2e against catalog games listed in scripts/prod-e2e-games.json.
 *
 * Usage:
 *   npm run test:e2e:prod:smoke
 *   npm run test:e2e:prod:smoke:one -- fermi-showdown
 *   npm run test:e2e:prod:playthrough
 *   npm run test:e2e:prod:playthrough:one -- matchwise
 *   npm run test:e2e:prod:playthrough -- --headed
 *   HEADED=1 PRODE2E_CONCURRENCY=2 npm run test:e2e:prod:playthrough
 *   PRODE2E_CONCURRENCY=2 npm run test:e2e:prod:smoke
 *
 * Requires E2E_CLEANUP_SECRET (same value as each Pages project's secret) for cleanup.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const manifestPath = path.join(rootDir, 'scripts/prod-e2e-games.json');

const DEFAULT_SCRIPT = 'test:e2e:prod:smoke';

/**
 * @param {string[]} argv
 * @returns {{ script: string; onePackage: string | undefined; headed: boolean }}
 */
function parseArgs(argv) {
    let script = DEFAULT_SCRIPT;
    let onePackage;
    let headed = process.env.HEADED === '1' || process.env.HEADED === 'true';
    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        if (arg === '--script') {
            script = argv[++i] ?? script;
        } else if (arg === '--one') {
            onePackage = argv[++i];
        } else if (arg === '--headed') {
            headed = true;
        } else if (arg && !arg.startsWith('-')) {
            onePackage = arg;
        }
    }
    return { script, onePackage, headed };
}

const { script, onePackage, headed } = parseArgs(process.argv.slice(2));
const suiteLabel = script.includes('playthrough') ? 'playthrough' : 'smoke';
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

/**
 * @param {string} pkg
 * @param {string} npmScript
 */
function packageHasScript(pkg, npmScript) {
    const pkgJsonPath = path.join(rootDir, 'packages', pkg, 'package.json');
    if (!existsSync(pkgJsonPath)) return false;
    const json = JSON.parse(readFileSync(pkgJsonPath, 'utf8'));
    return Boolean(json.scripts?.[npmScript]);
}

const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const reportRoot = path.join(rootDir, 'reports/prod-e2e', stamp);
mkdirSync(reportRoot, { recursive: true });

console.log(`Production ${suiteLabel} report dir: ${reportRoot}`);
console.log(`Script: ${script}`);
console.log(`Games: ${games.map(g => g.package).join(', ')}`);
console.log(`Concurrency: ${concurrency}`);
console.log(`Headed: ${headed ? 'yes' : 'no'}`);
if (!process.env.E2E_CLEANUP_SECRET) {
    console.warn('Warning: E2E_CLEANUP_SECRET unset — created games will not be deleted from production storage.');
}

/**
 * @typedef {{ package: string; baseURL: string; ok: boolean; skipped: boolean; durationMs: number; exitCode: number | null }} GameResult
 */

/**
 * @param {{ package: string; baseURL: string }} game
 * @returns {Promise<GameResult>}
 */
function runGame(game) {
    const started = Date.now();
    const reportDir = path.join(reportRoot, game.package);
    mkdirSync(reportDir, { recursive: true });

    return new Promise(resolve => {
        const child = spawn('npm', ['run', script, '-w', game.package, ...(headed ? ['--', '--headed'] : [])], {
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
                skipped: false,
                durationMs: Date.now() - started,
                exitCode: code
            });
        });
    });
}

/** @type {GameResult[]} */
const results = [];

async function runPool() {
    let index = 0;
    const workers = Array.from({ length: Math.min(concurrency, games.length) }, async () => {
        while (index < games.length) {
            const current = games[index++];
            if (!packageHasScript(current.package, script)) {
                if (onePackage) {
                    console.error(
                        `Package "${current.package}" has no ${script} (smoke-only this phase; try test:e2e:prod:smoke).`
                    );
                    process.exit(1);
                }
                console.log(`\n=== ${current.package} SKIPPED (no ${script}) ===\n`);
                results.push({
                    package: current.package,
                    baseURL: current.baseURL,
                    ok: true,
                    skipped: true,
                    durationMs: 0,
                    exitCode: null
                });
                continue;
            }
            console.log(`\n=== ${current.package} (${current.baseURL}) ===\n`);
            results.push(await runGame(current));
        }
    });
    await Promise.all(workers);
}

await runPool();

results.sort((a, b) => a.package.localeCompare(b.package));

const skipped = results.filter(r => r.skipped);
const ran = results.filter(r => !r.skipped);
const passed = ran.filter(r => r.ok);
const failed = ran.filter(r => !r.ok);
const summaryLines = [
    `# Production ${suiteLabel} E2E — ${stamp}`,
    '',
    `- Total: ${results.length}`,
    `- Passed: ${passed.length}`,
    `- Failed: ${failed.length}`,
    `- Skipped: ${skipped.length}`,
    `- Concurrency: ${concurrency}`,
    `- Script: ${script}`,
    `- Cleanup secret set: ${process.env.E2E_CLEANUP_SECRET ? 'yes' : 'no'}`,
    '',
    '| Package | Result | Duration | URL |',
    '| --- | --- | --- | --- |',
    ...results.map(r => {
        const secs = (r.durationMs / 1000).toFixed(1);
        const result = r.skipped ? 'SKIP' : r.ok ? 'PASS' : `FAIL (${r.exitCode})`;
        return `| ${r.package} | ${result} | ${secs}s | ${r.baseURL} |`;
    }),
    '',
    failed.length
        ? `## Failures\n\n${failed.map(f => `- **${f.package}** — see \`${path.relative(rootDir, path.join(reportRoot, f.package))}\``).join('\n')}`
        : skipped.length && !ran.length
          ? '## No playthroughs ran'
          : '## All runnable games passed',
    ''
];

const summaryPath = path.join(reportRoot, 'summary.md');
writeFileSync(summaryPath, summaryLines.join('\n'));
writeFileSync(
    path.join(reportRoot, 'summary.json'),
    JSON.stringify({ stamp, suiteLabel, script, concurrency, results }, null, 2)
);

console.log(`\n=== Summary ===`);
console.log(`Passed: ${passed.length}/${ran.length} ran (${skipped.length} skipped)`);
console.log(`Report: ${summaryPath}`);
if (failed.length) {
    console.log(`Failed: ${failed.map(f => f.package).join(', ')}`);
    process.exit(1);
}
