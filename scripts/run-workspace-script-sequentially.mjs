#!/usr/bin/env node
/**
 * Run an npm script across workspaces one package at a time.
 * Avoids parallel Playwright suites fighting over port 8787 (WebSocket worker).
 *
 * Usage: node scripts/run-workspace-script-sequentially.mjs test:e2e:waiting-room
 */
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptName = process.argv[2];
if (!scriptName) {
    console.error('Usage: node scripts/run-workspace-script-sequentially.mjs <npm-script-name>');
    process.exit(1);
}

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
const workspaces = (pkg.workspaces ?? []).flatMap((pattern) => {
    if (pattern === 'packages/*') {
        return execSync('ls packages', { cwd: rootDir, encoding: 'utf8' })
            .trim()
            .split('\n')
            .filter(Boolean);
    }
    return [];
});

const failures = [];

for (const name of workspaces) {
    const workspacePkgPath = path.join(rootDir, 'packages', name, 'package.json');
    let workspacePkg;
    try {
        workspacePkg = JSON.parse(readFileSync(workspacePkgPath, 'utf8'));
    } catch {
        continue;
    }

    if (!workspacePkg.scripts?.[scriptName]) {
        continue;
    }

    console.log(`\n=== ${name}: npm run ${scriptName} ===\n`);
    try {
        execSync(`npm run ${scriptName} -w ${name}`, {
            cwd: rootDir,
            stdio: 'inherit',
            env: {
                ...process.env,
                E2E_REUSE_SERVERS: 'false',
                // Avoid Playwright html reporter open:'always' hanging the sequential suite.
                CI: process.env.CI || 'true'
            }
        });
    } catch {
        failures.push(name);
    } finally {
        // Release vite/wrangler ports so the next package can bind its dev servers.
        // wrangler pages defaults to 8788; room/session workers use 8790–8796.
        try {
            execSync('npm run dev:kill', { cwd: rootDir, stdio: 'ignore' });
        } catch {
            /* ignore */
        }
        try {
            execSync(
                `for p in $(seq 5173 5195) $(seq 6173 6195) 8787 8788 8790 8791 8792 8793 8794 8795 8796; do lsof -ti:"$p" 2>/dev/null | xargs kill -9 2>/dev/null || true; done; sleep 2`,
                { cwd: rootDir, stdio: 'ignore', shell: '/bin/bash' }
            );
        } catch {
            /* ignore */
        }
    }
}

if (failures.length > 0) {
    console.error(`\nFailed workspaces: ${failures.join(', ')}`);
    process.exit(1);
}

console.log(`\nAll workspaces passed for ${scriptName}.`);
