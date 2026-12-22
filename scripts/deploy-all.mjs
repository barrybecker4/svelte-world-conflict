#!/usr/bin/env node
/**
 * Production deploy helper: Workers first, then Pages apps via Wrangler Direct Upload.
 *
 * Direct Upload skips the Cloudflare Pages Git builder (Free plan: 1 concurrent build).
 * Git-connected projects still accept `wrangler pages deploy`.
 *
 * Usage:
 *   node scripts/deploy-all.mjs
 *   node scripts/deploy-all.mjs --workers-only
 *   node scripts/deploy-all.mjs --pages-only
 *   node scripts/deploy-all.mjs --pages-only --package snake
 *   node scripts/deploy-all.mjs --skip-tests
 *   node scripts/deploy-all.mjs --list-packages
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Pages project name differs from wrangler.toml `name` for World Conflict. */
export const PAGES_APPS = [
    { package: 'account-platform', project: 'account-platform' },
    { package: 'babble', project: 'babble' },
    { package: 'barricade', project: 'barricade' },
    { package: 'boggle', project: 'boggle' },
    { package: 'capablanca-shogi', project: 'capablanca-shogi' },
    { package: 'code-cracker', project: 'code-cracker' },
    { package: 'conscious-call', project: 'conscious-call' },
    { package: 'depths-and-dragons', project: 'depths-and-dragons' },
    { package: 'fermi-showdown', project: 'fermi-showdown' },
    { package: 'galactic-conflict', project: 'galactic-conflict' },
    { package: 'galactopoly', project: 'galactopoly' },
    { package: 'into-the-singularity', project: 'into-the-singularity' },
    { package: 'mastery-quest', project: 'mastery-quest' },
    { package: 'matchwise', project: 'matchwise' },
    { package: 'q-day', project: 'q-day' },
    { package: 'quantum-tic-tac-toe', project: 'quantum-tic-tac-toe' },
    { package: 'snake', project: 'snake' },
    { package: 'space-war', project: 'space-war' },
    { package: 'splash', project: 'splash' },
    { package: 'sudoku-race', project: 'sudoku-race' },
    { package: 'tank-battle', project: 'tank-battle' },
    { package: 'tic-tac-toe', project: 'tic-tac-toe' },
    { package: 'usage-stats', project: 'usage-stats' },
    { package: 'warfront', project: 'warfront' },
    { package: 'web-hockey', project: 'web-hockey' },
    { package: 'world-conflict', project: 'world-conflict' }
];

const WORKER_SCRIPTS = [
    'deploy:worker',
    'deploy:tank-battle-room',
    'deploy:space-war-room',
    'deploy:warfront-room',
    'deploy:snake-room',
    'deploy:web-hockey-room',
    'deploy:splash-room',
    'deploy:singularity-game-room',
    'deploy:depths-session',
    'deploy:mastery-quest-session'
];

function parseArgs(argv) {
    const opts = {
        workersOnly: false,
        pagesOnly: false,
        skipTests: false,
        listPackages: false,
        packageName: null,
        help: false
    };
    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        if (arg === '--help' || arg === '-h') opts.help = true;
        else if (arg === '--workers-only') opts.workersOnly = true;
        else if (arg === '--pages-only') opts.pagesOnly = true;
        else if (arg === '--skip-tests') opts.skipTests = true;
        else if (arg === '--list-packages') opts.listPackages = true;
        else if (arg === '--package') opts.packageName = argv[++i];
        else throw new Error(`Unknown argument: ${arg}`);
    }
    if (opts.workersOnly && opts.pagesOnly) {
        throw new Error('Use only one of --workers-only or --pages-only');
    }
    if (opts.packageName && opts.workersOnly) {
        throw new Error('--package cannot be combined with --workers-only');
    }
    return opts;
}

function printHelp() {
    console.log(`Usage: node scripts/deploy-all.mjs [options]

Deploy production Workers, then build and wrangler-pages-deploy each Pages app.

Options:
  --workers-only         Deploy Workers only
  --pages-only           Build and upload Pages apps only
  --package <name>       One Pages package (implies --pages-only)
  --skip-tests           Skip Vitest before each Pages build
  --list-packages        Print Pages package names as JSON and exit
  -h, --help             Show help`);
}

function run(command, args, { cwd = repoRoot } = {}) {
    console.log(`\n[deploy-all] ${command} ${args.join(' ')}${cwd !== repoRoot ? ` (cwd: ${cwd})` : ''}`);
    const result = spawnSync(command, args, {
        cwd,
        stdio: 'inherit',
        env: process.env,
        shell: false
    });
    if (result.status !== 0) {
        throw new Error(`${command} ${args.join(' ')} failed with exit ${result.status ?? 1}`);
    }
}

function gitOutput(args) {
    const result = spawnSync('git', args, { cwd: repoRoot, encoding: 'utf8' });
    if (result.status !== 0) return '';
    return (result.stdout || '').trim();
}

function packageHasTest(packageName) {
    const pkgPath = path.join(repoRoot, 'packages', packageName, 'package.json');
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
    return typeof pkg.scripts?.test === 'string';
}

function deployWorkers() {
    run('npm', ['run', 'build', '-w', 'multiplayer-framework']);
    for (const script of WORKER_SCRIPTS) {
        run('npm', ['run', script]);
    }
}

function deployPagesApp(app, { skipTests }) {
    const packageDir = path.join(repoRoot, 'packages', app.package);
    if (!existsSync(path.join(packageDir, 'package.json'))) {
        throw new Error(`Missing package ${app.package}`);
    }

    if (!skipTests && packageHasTest(app.package)) {
        run('npm', ['run', 'test', '-w', app.package]);
        if (app.package === 'depths-and-dragons') {
            run('npm', ['run', 'test', '-w', '@dnd/game-core']);
        }
    }

    run('npm', ['run', 'build', '-w', app.package]);

    const distDir = path.join(packageDir, 'dist');
    if (!existsSync(distDir)) {
        throw new Error(`Build output missing: ${distDir}`);
    }

    const commitHash = gitOutput(['rev-parse', 'HEAD']);
    const commitMessage = gitOutput(['log', '-1', '--pretty=%s']);
    const dirty = gitOutput(['status', '--porcelain']).length > 0;
    const deployArgs = [
        'wrangler',
        'pages',
        'deploy',
        'dist',
        '--project-name',
        app.project,
        '--branch',
        'master',
        `--commit-dirty=${dirty ? 'true' : 'false'}`
    ];
    if (commitHash) deployArgs.push('--commit-hash', commitHash);
    if (commitMessage) deployArgs.push('--commit-message', commitMessage);

    run('npx', deployArgs, { cwd: packageDir });
}

function resolvePagesApps(packageName) {
    if (!packageName) return PAGES_APPS;
    const app = PAGES_APPS.find(entry => entry.package === packageName);
    if (!app) {
        throw new Error(
            `Unknown Pages package "${packageName}". Known: ${PAGES_APPS.map(entry => entry.package).join(', ')}`
        );
    }
    return [app];
}

function main() {
    const opts = parseArgs(process.argv.slice(2));
    if (opts.help) {
        printHelp();
        return;
    }
    if (opts.listPackages) {
        console.log(JSON.stringify(PAGES_APPS.map(app => app.package)));
        return;
    }

    const pagesOnly = opts.pagesOnly || Boolean(opts.packageName);
    if (!pagesOnly) {
        console.log('[deploy-all] Deploying Workers');
        deployWorkers();
    }
    if (!opts.workersOnly) {
        const apps = resolvePagesApps(opts.packageName);
        console.log(`[deploy-all] Deploying ${apps.length} Pages app(s)`);
        for (const app of apps) {
            deployPagesApp(app, { skipTests: opts.skipTests });
        }
    }
    console.log('\n[deploy-all] Done');
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
    try {
        main();
    } catch (err) {
        console.error(err instanceof Error ? err.message : err);
        process.exit(1);
    }
}
